import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroConflito } from '../../../../compartilhado/domain/erros';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { ExecucaoApi, type SaidaConsultaBase, TEMPO_LIMITE_CONSULTA_S } from '../../../execucao/application/api/execucao.api';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import { LimitePorMinuto } from '../../domain/services/limite-por-minuto';
import { LimiteSimultaneo } from '../../domain/services/limite-simultaneo';
import {
  JANELA_PERGUNTAS_MS,
  LIMITE_PERGUNTAS_POR_MINUTO,
  LIMITE_TESTES_BASE_SIMULTANEOS,
  LIMITE_TOKENS_RESPOSTA_BASE,
  motivoIndisponivel,
  type ResultadoTesteBase,
} from '../../domain/teste-base';
import { exigirEmpresaFechada } from '../permissoes';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

const TEXTO_SEM_ITENS = 'Esta base ainda não tem conteúdo pronto. Adicione itens e aguarde o processamento.';
const TEXTO_SEM_PROVEDOR = 'Cadastre um provedor de IA com chave em Provedores para testar a base.';
// [PROPOSTA] DEV-361, entrega 6: dois textos novos, só para a equipe Upp (aguardam aprovação do João). Este e o de `textoCotaEsgotada`.
const TEXTO_SEM_PROVEDOR_UPP = 'A Upp não tem uma chave de IA ativa para testar a base. Um administrador da Upp pode cadastrar em Provedores.';
const TEXTO_REPROCESSAR = 'Esta base foi processada com um modelo que o provedor atual não consegue consultar. Reprocesse a base e tente de novo.';

const textoCotaEsgotada = (daUpp: boolean, limite: number) =>
  daUpp
    ? `A cota de ${limite} perguntas de teste de base da Upp nesta empresa acabou. Ela volta amanhã.`
    : `A cota diária de ${limite} perguntas de teste de base desta empresa acabou. Ela volta amanhã; fale com a Upp se precisar de mais.`;

/**
 * Chat "Testar base": UMA pergunta do gestor, ou da equipe Upp, contra a revisão atual de UMA base, sem agente e sem memória. A busca, o corte e a resposta
 * são do motor (`POST /v1/consultar-base`). A pergunta, a resposta e o texto dos trechos NÃO são gravados em banco, log nem auditoria:
 * só ids e números. Ordem das checagens (cada uma antes de qualquer custo): limite por minuto, vaga do usuário e da empresa, base (404),
 * itens prontos, provedor, cota diária; só então o motor.
 */
@Injectable()
export class TestarBaseUseCase {
  private readonly logger = new Logger('Teste');
  private readonly porMinuto = new LimitePorMinuto(LIMITE_PERGUNTAS_POR_MINUTO, JANELA_PERGUNTAS_MS);
  /** Um teste por vez por usuário e {@link LIMITE_TESTES_BASE_SIMULTANEOS} por empresa (por processo; a trava abaixo vale entre processos). */
  private readonly porUsuario = new LimiteSimultaneo(1);
  private readonly porEmpresa = new LimiteSimultaneo(LIMITE_TESTES_BASE_SIMULTANEOS);

  constructor(
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(ExecucaoApi) private readonly execucao: ExecucaoApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio,
    private readonly travas: TravaExclusiva,
  ) {}

  async executar(ctx0: ContextoAcesso, baseId: string, pergunta: string): Promise<ResultadoTesteBase> {
    exigirEmpresaFechada(ctx0);
    const ctx = ctx0.paraTenant(ctx0.exigirTenant());
    const tenantId = ctx.exigirTenant();
    const usuarioId = ctx.usuarioId ?? 'sistema';

    // Cada tentativa que passa daqui entra na janela, mesmo se uma checagem abaixo a recusar; a recusada por excesso não entra.
    const espera = this.porMinuto.tentar(`${tenantId}:${usuarioId}`);
    if (espera) {
      throw new ErroAplicacao('LIMITE_POR_MINUTO', `Você fez mais de ${LIMITE_PERGUNTAS_POR_MINUTO} perguntas em um minuto. Aguarde alguns segundos e tente de novo.`, 429, {
        aguardarSegundos: espera.aguardarSegundos,
        limitePorMinuto: LIMITE_PERGUNTAS_POR_MINUTO,
      });
    }
    // Reservas síncronas: confere e soma sem await no meio, então rajadas simultâneas não passam do limite.
    const liberarUsuario = this.porUsuario.reservar(`${tenantId}:${usuarioId}`);
    if (!liberarUsuario) throw new ErroConflito('A pergunta anterior ainda está sendo respondida. Aguarde um instante.', 'TESTE_EM_ANDAMENTO');
    const liberarEmpresa = this.porEmpresa.reservar(tenantId);
    if (!liberarEmpresa) {
      liberarUsuario();
      throw new ErroAplicacao('TESTES_SIMULTANEOS', 'Há testes demais em andamento nesta empresa. Aguarde um deles terminar e tente de novo.', 429, { aguardarSegundos: 5 });
    }
    try {
      const r = await this.travas.tentar(`teste:base:${tenantId}:${usuarioId}`, () => this.processar(ctx, tenantId, baseId, pergunta));
      if (!r.obtida) throw new ErroConflito('A pergunta anterior ainda está sendo respondida. Aguarde um instante.', 'TESTE_EM_ANDAMENTO');
      return r.valor;
    } finally {
      liberarEmpresa();
      liberarUsuario();
    }
  }

  private async processar(ctx: ContextoAcesso, tenantId: string, baseId: string, pergunta: string): Promise<ResultadoTesteBase> {
    const estado = await this.conhecimento.estadoParaTeste(ctx, baseId); // 404 se a base não é desta empresa
    if (!estado.revisaoAtualId || estado.itens.prontos === 0) {
      throw new ErroAplicacao('BASE_SEM_ITENS_PRONTOS', TEXTO_SEM_ITENS, 409, { itens: estado.itens });
    }
    const provedor = await this.provedores.provedorParaRespostaDeBase(ctx);
    if (!provedor) throw new ErroConflito(ctx.ehUpp ? TEXTO_SEM_PROVEDOR_UPP : TEXTO_SEM_PROVEDOR, 'PROVEDOR_SEM_CHAVE');
    if (motivoIndisponivel(estado, provedor) === 'REPROCESSAR') throw new ErroConflito(TEXTO_REPROCESSAR, 'BASE_REPROCESSAR');

    const [limiteDiario, usadasHoje] = await Promise.all([this.repositorio.cotaDiariaPerguntasBase(ctx), this.execucao.contarConsultasDeBaseHoje(ctx)]);
    if (usadasHoje >= limiteDiario) {
      throw new ErroAplicacao('COTA_TESTE_BASE_ATINGIDA', textoCotaEsgotada(ctx.ehUpp, limiteDiario), 429, {
        limiteDiario,
        restanteHoje: 0,
      });
    }

    // Fora de qualquer transação (I/O externo). Nunca repete. Quem grava o consumo é a ExecucaoApi (uma linha, também na falha).
    const saida = await this.execucao.consultarBase(ctx, {
      tenantId,
      baseId,
      revisaoId: estado.revisaoAtualId,
      pergunta,
      provedorId: provedor.provedorId,
      provedorTipo: provedor.tipo,
      modelo: provedor.modelo,
      esforco: provedor.esforco,
      temperatura: provedor.temperatura,
      limiteTokensResposta: LIMITE_TOKENS_RESPOSTA_BASE,
      tempoLimiteS: TEMPO_LIMITE_CONSULTA_S,
    });
    await this.auditar(ctx, baseId, estado.revisaoAtualId, saida);

    if (saida.status === 'falha') {
      if (saida.codigoFalha === 'embedding_indisponivel') throw new ErroConflito(TEXTO_REPROCESSAR, 'BASE_REPROCESSAR');
      throw new ErroAplicacao('CONSULTA_FALHOU', 'Não foi possível consultar a base agora. Tente de novo em instantes.', 503, { codigoFalha: saida.codigoFalha });
    }
    return {
      encontrou: saida.encontrou,
      resposta: saida.resposta,
      trechos: saida.trechos.map((t) => ({ itemId: t.itemId, nome: t.nome, tipo: t.tipo, texto: t.texto, similaridade: t.similaridade, faixa: t.faixa, usado: t.usado })),
      modelo: { provedor: provedor.nome, resposta: saida.consumo.chamadasModelo > 0 ? provedor.modelo : null, embedding: saida.modeloEmbedding },
      consumo: { tokensEntrada: saida.consumo.tokensEntrada, tokensSaida: saida.consumo.tokensSaida, chamadasModelo: saida.consumo.chamadasModelo, duracaoMs: saida.consumo.duracaoMs },
      demonstracao: saida.demonstracao,
      restanteHoje: Math.max(0, limiteDiario - usadasHoje - 1),
    };
  }

  /** `base.testada`: só ids e números. Nunca a pergunta, a resposta nem o texto dos trechos. */
  private async auditar(ctx: ContextoAcesso, baseId: string, revisaoId: string, saida: SaidaConsultaBase): Promise<void> {
    try {
      await this.auditoria.registrar(ctx, {
        tipo: 'base.testada',
        entidade: 'knowledge_base',
        entidadeId: baseId,
        resumo: saida.status === 'ok' ? 'Pergunta de teste feita à base.' : 'Pergunta de teste à base falhou.',
        mudancas: {
          revisaoId,
          status: saida.status,
          encontrou: saida.encontrou,
          trechosUsados: saida.trechos.filter((t) => t.usado).length,
          trechosDescartados: saida.trechos.filter((t) => !t.usado).length,
          tokensEntrada: saida.consumo.tokensEntrada,
          tokensSaida: saida.consumo.tokensSaida,
          chamadasModelo: saida.consumo.chamadasModelo,
          duracaoMs: saida.consumo.duracaoMs,
          codigoFalha: saida.codigoFalha,
          demonstracao: saida.demonstracao,
        },
      });
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria do teste da base.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}
