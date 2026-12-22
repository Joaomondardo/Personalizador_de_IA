import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import {
  assinaturaDaEntrada,
  type ConflitoChecado,
  type EntradaChecagem,
  ErroChecagem,
  type MotivoNaoRodou,
  validarResposta,
} from '../../domain/services/checagem-conflito';
import { VERSAO_INSTRUCAO } from '../../domain/services/instrucao-checagem';
import {
  CHECAGENS_CONFLITO_REPOSITORIO,
  type ChecagemRegistro,
  type ChecagensConflitoRepositorio,
  type ConfirmacaoChecagem,
} from '../ports/checagens-conflito-repositorio.port';
import { VERIFICADOR_CONFLITOS, type VerificadorConflitos } from '../ports/verificador-conflitos.port';

export type EstadoChecagem = 'DISPENSADA' | 'DESLIGADA' | 'SEM_CONFLITO' | 'COM_CONFLITO' | 'NAO_RODOU';

export interface ResultadoChecagem {
  estado: EstadoChecagem;
  /** A linha gravada; `null` na dispensada (ela não grava). */
  registro: ChecagemRegistro | null;
  assinatura: string | null;
  conflitos: ConflitoChecado[];
  motivo?: MotivoNaoRodou;
  duracaoMs?: number;
}

/**
 * Checagem de conflito entre as regras (DEV-364). Roda FORA da transação de publicar: a chamada é paga e demora, e não pode segurar o bloqueio do
 * agente. Nunca lança por falha da IA: falha, demora e falta de chave viram `NAO_RODOU` e a publicação segue (casos 10 a 13). As propriedades do
 * ambiente são lidas a cada chamada. Nada de texto de regra, frase da IA ou chave vai ao log.
 */
@Injectable()
export class ChecagemConflitoService {
  private readonly logger = new Logger(ChecagemConflitoService.name);
  /** Uma só chamada por empresa, agente e assinatura ao mesmo tempo (dois cliques seguidos não pagam duas vezes). */
  private readonly emVoo = new Map<string, Promise<ResultadoChecagem>>();

  constructor(
    @Inject(VERIFICADOR_CONFLITOS) private readonly verificador: VerificadorConflitos,
    @Inject(CHECAGENS_CONFLITO_REPOSITORIO) private readonly repositorio: ChecagensConflitoRepositorio,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  /** `true` se a checagem pode chamar a IA agora (interruptor ligado). Serve para pular as conferências antecipadas quando ela nem vai rodar. */
  get ativa(): boolean {
    return this.ambiente.CHECAGEM_CONFLITO_ATIVA;
  }

  async checar(ctx: ContextoAcesso, agenteId: string, rascunhoHash: string, entrada: EntradaChecagem | null): Promise<ResultadoChecagem> {
    if (!entrada) return { estado: 'DISPENSADA', registro: null, assinatura: null, conflitos: [] };
    const modelo = this.ambiente.MODO_DEMONSTRACAO ? 'demonstracao' : this.ambiente.CHECAGEM_CONFLITO_MODELO;
    const assinatura = assinaturaDaEntrada(entrada, VERSAO_INSTRUCAO, modelo);
    if (!this.ambiente.CHECAGEM_CONFLITO_ATIVA) {
      // Desligada não chama nada e não grava linha (especificação 4.3 e 5.1): a publicação só registra, na auditoria dela, que a checagem estava desligada.
      return { estado: 'DESLIGADA', registro: null, assinatura, conflitos: [], motivo: 'DESLIGADA', duracaoMs: 0 };
    }
    const chave = `${ctx.exigirTenant()}:${agenteId}:${assinatura}`;
    const jaAndando = this.emVoo.get(chave);
    if (jaAndando) return jaAndando;
    const existente = await this.repositorio.buscarFinal(ctx, agenteId, assinatura);
    if (existente) return this.doRegistro(existente, assinatura);
    // Outra chamada pode ter entrado em voo durante a busca acima (a linha dela ainda não existia quando buscamos).
    const andando = this.emVoo.get(chave);
    if (andando) return andando;
    const nova = this.rodar(ctx, agenteId, rascunhoHash, entrada, assinatura, modelo).finally(() => this.emVoo.delete(chave));
    this.emVoo.set(chave, nova);
    return nova;
  }

  /** Liga a linha da checagem à versão criada e, se alguém publicou mesmo assim, grava quem (vem da sessão, nunca do corpo da requisição). */
  async registrarPublicacao(ctx: ContextoAcesso, resultado: ResultadoChecagem, versaoId: string, confirmacao: ConfirmacaoChecagem | null, t: TransacaoCtx): Promise<void> {
    if (!resultado.registro) return;
    await this.repositorio.definirVersao(ctx, resultado.registro.id, versaoId, confirmacao, t);
  }

  private doRegistro(r: ChecagemRegistro, assinatura: string): ResultadoChecagem {
    const conflitos = r.resultado?.conflitos ?? [];
    return { estado: r.situacao === 'COM_CONFLITO' && conflitos.length > 0 ? 'COM_CONFLITO' : 'SEM_CONFLITO', registro: r, assinatura, conflitos };
  }

  private async rodar(
    ctx: ContextoAcesso,
    agenteId: string,
    rascunhoHash: string,
    entrada: EntradaChecagem,
    assinatura: string,
    modeloAssinado: string,
  ): Promise<ResultadoChecagem> {
    const inicio = Date.now();
    const controle = new AbortController();
    let relogio: ReturnType<typeof setTimeout> | undefined;
    try {
      const prazo = new Promise<never>((_, rejeitar) => {
        relogio = setTimeout(() => {
          controle.abort();
          rejeitar(new ErroChecagem('TEMPO_ESGOTADO'));
        }, this.ambiente.CHECAGEM_CONFLITO_TIMEOUT_MS);
      });
      const feito = await Promise.race([this.verificador.verificar(ctx, entrada, controle.signal), prazo]);
      const validada = validarResposta(feito.resposta, entrada);
      try {
        const registro = await this.repositorio.registrar(ctx, {
          agentId: agenteId,
          assinatura,
          rascunhoHash,
          situacao: validada.conflitos.length > 0 ? 'COM_CONFLITO' : 'SEM_CONFLITO',
          motivoNaoRodou: null,
          modo: feito.modo,
          modelo: feito.modelo,
          versaoInstrucao: VERSAO_INSTRUCAO,
          resultado: validada,
          tokensEntrada: feito.tokensEntrada,
          tokensSaida: feito.tokensSaida,
          duracaoMs: Date.now() - inicio,
          provedorId: feito.provedorId,
        });
        return this.doRegistro(registro, assinatura);
      } catch (erroDeGravacao) {
        // A IA respondeu (e foi paga) e só a gravação falhou: o conflito achado vale mesmo sem linha. Sem linha não há reaproveitamento.
        this.logger.warn(`Checagem de conflito: a resposta não foi gravada (${erroDeGravacao instanceof Error ? erroDeGravacao.name : 'erro'}).`);
        return { estado: validada.conflitos.length > 0 ? 'COM_CONFLITO' : 'SEM_CONFLITO', registro: null, assinatura, conflitos: validada.conflitos };
      }
    } catch (erro) {
      const motivo: MotivoNaoRodou = erro instanceof ErroChecagem ? erro.motivo : 'ERRO_PROVEDOR';
      // Só o motivo e o nome do erro vão ao log: a mensagem pode trazer trecho da regra, da resposta ou da chave.
      this.logger.warn(`Checagem de conflito não rodou (${motivo}${erro instanceof ErroChecagem ? '' : `, ${erro instanceof Error ? erro.name : 'erro'}`}).`);
      return this.naoRodou(ctx, agenteId, rascunhoHash, assinatura, modeloAssinado, motivo, Date.now() - inicio);
    } finally {
      if (relogio) clearTimeout(relogio);
    }
  }

  private async naoRodou(
    ctx: ContextoAcesso,
    agenteId: string,
    rascunhoHash: string,
    assinatura: string,
    modelo: string,
    motivo: MotivoNaoRodou,
    duracaoMs: number,
    estado: 'DESLIGADA' | 'NAO_RODOU' = 'NAO_RODOU',
  ): Promise<ResultadoChecagem> {
    let registro: ChecagemRegistro | null = null;
    try {
      registro = await this.repositorio.registrar(ctx, {
        agentId: agenteId,
        assinatura,
        rascunhoHash,
        situacao: 'NAO_RODOU',
        motivoNaoRodou: motivo,
        modo: this.ambiente.MODO_DEMONSTRACAO ? 'DEMONSTRACAO' : 'REAL',
        modelo,
        versaoInstrucao: VERSAO_INSTRUCAO,
        resultado: null,
        tokensEntrada: 0,
        tokensSaida: 0,
        duracaoMs,
        provedorId: null,
      });
    } catch (erro) {
      // Nem a falha de gravar a linha impede de publicar: a auditoria da publicação ainda registra que a checagem não rodou.
      this.logger.warn(`Checagem de conflito: a linha não foi gravada (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
    return { estado, registro, assinatura, conflitos: [], motivo, duracaoMs };
  }
}
