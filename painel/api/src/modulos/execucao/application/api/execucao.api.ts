import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EntradaConsultaBase, SaidaConsultaBase } from '../../domain/consulta-base';
import type { EntradaExecucao, SaidaExecucao, SaudeMotor } from '../../domain/execucao';

export type {
  AcaoExecutada,
  CodigoFalha,
  ConsumoExecucao,
  DetalhesTeste,
  EncerramentoExecucao,
  EntradaExecucao,
  FonteUsada,
  ModoExecucao,
  ResultadoExecucao,
  ResultadoFormatacao,
  StatusFormatacao,
  SaidaExecucao,
  SaudeMotor,
} from '../../domain/execucao';

export type {
  CodigoFalhaConsulta,
  ConsumoConsulta,
  EntradaConsultaBase,
  FaixaTrecho,
  SaidaConsultaBase,
  TipoTrechoConsulta,
  TrechoConsultado,
} from '../../domain/consulta-base';
export { TEMPO_LIMITE_CONSULTA_S } from '../../domain/consulta-base';

export { houveAcaoComEfeito } from '../../domain/services/acao-com-efeito';

export interface ExecucaoApi {
  /**
   * Chama o motor (fora de qualquer transação), grava `token_audits` (modo teste ou produção) e
   * devolve a saída. Motor fora do ar, timeout ou resposta inválida NÃO lançam: viram
   * `status = 'falha'` com `codigoFalha = 'erro_interno'` (spec 6.7). Nunca repete a chamada.
   * `encerramento` já traz a interpretação de "ação não confirmada" (ver `EncerramentoExecucao`).
   * Se `ctx.tenantId` existe e difere de `entrada.tenantId`, devolve `erro_interno` sem chamar o motor.
   */
  executar(ctx: ContextoAcesso, entrada: EntradaExecucao): Promise<SaidaExecucao>;
  /**
   * `POST /v1/consultar-base` do motor (chat "Testar base"): uma pergunta contra uma revisão. Fora de qualquer transação; grava UMA linha de
   * `token_audits` (origem `teste_base`, modo TESTE, sem agente), também na falha. Motor fora do ar, timeout ou resposta inválida NÃO lançam:
   * viram `status = 'falha'` (`erro_interno` ou `tempo_esgotado`). Nunca repete. Se `ctx.tenantId` difere de `entrada.tenantId`, devolve
   * `erro_interno` sem chamar o motor e sem gravar. A pergunta e o texto das respostas nunca são gravados nem logados.
   */
  consultarBase(ctx: ContextoAcesso, entrada: EntradaConsultaBase): Promise<SaidaConsultaBase>;
  /** Perguntas do Testar base na empresa do contexto desde 00:00 de hoje (America/Sao_Paulo), inclusive as que falharam: base da cota diária. A equipe Upp e o cliente contam separado, pelo papel do contexto. */
  contarConsultasDeBaseHoje(ctx: ContextoAcesso): Promise<number>;
  /** `GET /saude` do motor, para a tela da Upp. Nunca lança. */
  saudeMotor(): Promise<SaudeMotor>;
}

export const ExecucaoApi = Symbol('ExecucaoApi');
