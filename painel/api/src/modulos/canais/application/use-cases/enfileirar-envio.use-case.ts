import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { FilaApi } from '../../../fila/application/api/fila.api';
import type { EnvioMensagem, TipoCanal } from '../../domain/canal';
import type { SequenciaEnvio } from '../../domain/envio-job';
import { JOB_ENVIAR_MENSAGEM, MAX_PARTES_SEQUENCIA, PREFIXO_CHAVE_ENVIO, PRIORIDADE_ENVIO } from '../../domain/envio-job';

export interface OpcoesEnvio {
  /** Obrigatória: a mesma chave nunca enfileira o envio duas vezes (ex.: `resposta:<id da mensagem recebida>`). */
  chaveIdempotencia: string;
  /** Envio com atraso (`ia.envio` do manifesto). 0 ou ausente: imediato. */
  atrasoSegundos?: number;
  /** Só para auditoria da sequência (id do agente, nunca texto). */
  agenteId?: string;
}

export interface EnvioSequencia {
  conversaId: string;
  /** De 1 a 6 mensagens, em ordem de envio. */
  partes: string[];
}

export interface EnvioEnfileirado {
  jobId: string;
  /** `true` quando a chave já existia: nada novo foi criado. */
  duplicado: boolean;
}

const ATRASO_MAXIMO_S = 3600;

@Injectable()
export class EnfileirarEnvioUseCase {
  constructor(@Inject(FilaApi) private readonly fila: FilaApi) {}

  /**
   * Várias mensagens em ordem. Só o job da 1ª parte é criado aqui (com a chave de hoje); cada job enfileira o seguinte depois de
   * enviar a sua parte (ver `EnviarMensagemUseCase`). Com uma parte só é o envio simples de sempre.
   */
  async sequencia(ctx: ContextoAcesso, tipo: TipoCanal, envio: EnvioSequencia, opcoes: OpcoesEnvio, t?: TransacaoCtx): Promise<EnvioEnfileirado> {
    const { partes } = envio;
    if (partes.length < 1 || partes.length > MAX_PARTES_SEQUENCIA) throw new ErroValidacao(`Uma sequência tem de 1 a ${MAX_PARTES_SEQUENCIA} mensagens.`);
    if (partes.length === 1) return this.executar(ctx, tipo, { conversaId: envio.conversaId, texto: partes[0]! }, opcoes, t);
    return this.executar(ctx, tipo, { conversaId: envio.conversaId, texto: partes[0]! }, opcoes, t, {
      sequencia: {
        chave: opcoes.chaveIdempotencia,
        indice: 0,
        total: partes.length,
        atrasoSegundos: opcoes.atrasoSegundos ?? 0,
        ...(opcoes.agenteId ? { agenteId: opcoes.agenteId } : {}),
        inicio: new Date().toISOString(),
      },
      restantes: partes.slice(1),
    });
  }

  async executar(ctx: ContextoAcesso, tipo: TipoCanal, envio: EnvioMensagem, opcoes: OpcoesEnvio, t?: TransacaoCtx, continuacao?: { sequencia: SequenciaEnvio; restantes: string[] }, chaveDoJob?: string): Promise<EnvioEnfileirado> {
    if (!opcoes.chaveIdempotencia.trim()) throw new ErroValidacao('Informe a chave de idempotência do envio.');
    if (!envio.texto.trim() || !envio.conversaId.trim()) throw new ErroValidacao('Informe a conversa e o texto a enviar.');
    const atraso = opcoes.atrasoSegundos ?? 0;
    if (!Number.isFinite(atraso) || atraso < 0 || atraso > ATRASO_MAXIMO_S) throw new ErroValidacao('O atraso do envio precisa estar entre 0 e 3600 segundos.');

    const job = await this.fila.enfileirar(
      ctx,
      {
        tipo: JOB_ENVIAR_MENSAGEM,
        payload: { canalTipo: tipo, conversaId: envio.conversaId, texto: envio.texto, ...(continuacao ? { sequencia: continuacao.sequencia, restantes: continuacao.restantes } : {}) },
        prioridade: PRIORIDADE_ENVIO,
        // O texto só existe no payload até o envio terminar (ou falhar de vez): depois a fila o apaga.
        camposSensiveis: continuacao ? ['texto', 'restantes'] : ['texto'],
        ...(atraso > 0 ? { executarApos: new Date(Date.now() + atraso * 1000) } : {}),
        chaveIdempotencia: `${PREFIXO_CHAVE_ENVIO}${chaveDoJob ?? opcoes.chaveIdempotencia}`,
        // Explícito: a herança pelo contexto assíncrono fica só como reserva (a fila usa o agente do job que está rodando).
        ...(opcoes.agenteId ? { agenteId: opcoes.agenteId } : {}),
      },
      t,
    );
    return { jobId: job.id, duplicado: job.duplicado };
  }
}
