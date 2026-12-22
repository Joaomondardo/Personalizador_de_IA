import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CanalFactory, CredenciaisCanal, EnvioMensagem, EquipeCanal, ItemCatalogo, PainelCanal, RecursoCatalogo, RegistroSimulado, TipoCanal } from '../../domain/canal';

export { idDoCanalSeguro } from '../../domain/id-canal-seguro';

export type {
  AlteracoesContato,
  AtendimentoCanal,
  Canal,
  CanalAcoes,
  CanalAtendimentos,
  CanalCatalogo,
  CanalEntrada,
  CanalFactory,
  CanalSaida,
  CredenciaisCanal,
  DadosContato,
  DestinoTransferenciaCanal,
  EnvioMensagem,
  EquipeCanal,
  FiltroAtendimentos,
  ItemCatalogo,
  MensagemEntrante,
  PainelCanal,
  PedidoCriarCardCanal,
  RecursoCatalogo,
  RegistroSimulado,
  RequisicaoBruta,
  ResultadoAcaoCanal,
  ResultadoAtendimentos,
  ResultadoCardCrm,
  ResultadoCatalogo,
  ResultadoCriarCardCanal,
  ResultadoPainel,
  ResultadoConsultaContato,
  ResultadoEnvio,
  ResultadoValidacao,
  TipoCanal,
  TipoMensagem,
} from '../../domain/canal';
export { ErroPayloadInvalido, TIPOS_CANAL } from '../../domain/canal';

/** Código do erro de "equipes indisponíveis" (a fonte de equipes não responde ou não está implementada). */
export const CODIGO_EQUIPES_INDISPONIVEIS = 'EQUIPES_INDISPONIVEIS';

export interface CanaisApi extends CanalFactory {
  /**
   * Enfileira o envio como job `canais.enviar_mensagem` (prioridade 0, retry/backoff da fila, 4xx = falha
   * definitiva), respeitando UPPCHANNEL_RPS por empresa na hora de enviar. `chaveIdempotencia` é OBRIGATÓRIA:
   * a mesma chave nunca gera dois envios (use algo como `resposta:<id da mensagem recebida>`).
   * `atrasoSegundos` (envio com atraso) vira `executarApos`. Com `t`, o job entra na transação do chamador.
   */
  enfileirarEnvio(
    ctx: ContextoAcesso,
    tipo: TipoCanal,
    envio: EnvioMensagem,
    opcoes: { chaveIdempotencia: string; atrasoSegundos?: number },
    t?: TransacaoCtx,
  ): Promise<{ jobId: string; duplicado: boolean }>;
  /**
   * Várias mensagens em ordem (de 1 a 6). Só a 1ª entra na fila agora; cada parte enfileira a seguinte DEPOIS de enviada, com
   * `executarApos = agora + atrasoSegundos` (o atraso vale antes de CADA parte). Chave e retry como em `enfileirarEnvio`; falha
   * transitória repete só a parte, falha definitiva interrompe a sequência (evento `canais.sequencia_interrompida`).
   * `agenteId` serve só à auditoria. Uma parte só equivale a `enfileirarEnvio`.
   */
  enfileirarSequencia(
    ctx: ContextoAcesso,
    tipo: TipoCanal,
    envio: { conversaId: string; partes: string[] },
    opcoes: { chaveIdempotencia: string; atrasoSegundos?: number; agenteId?: string },
    t?: TransacaoCtx,
  ): Promise<{ jobId: string; duplicado: boolean }>;
  /**
   * Adição: credenciais da empresa para o canal (token Uppchannel decifrado).
   * Para validar webhook e chamar ações. Nunca devolver ao navegador nem registrar em log.
   */
  obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisCanal>;
  /** Adição: o que o canal simulado registrou para a empresa do contexto (demonstração e testes). */
  enviosSimulados(ctx: ContextoAcesso): RegistroSimulado[];
  /**
   * Equipes, atendentes, etiquetas ou painéis de CRM da empresa do contexto (cache de 60 s por empresa e recurso; falha do canal = 503
   * `ErroAplicacao`). Vale também para as consultas do chat de teste: sempre a lista real da empresa, nunca uma lista fictícia.
   */
  listarCatalogo(ctx: ContextoAcesso, recurso: RecursoCatalogo): Promise<{ itens: ItemCatalogo[] }>;
  /** Um painel de CRM com etapas e motivos de perda. Mesmas regras de `listarCatalogo`. `painelId` já validado por `idDoCanalSeguro`. */
  obterPainelCrm(ctx: ContextoAcesso, painelId: string): Promise<PainelCanal>;
  /** Equipe ativa da empresa do contexto; `null` se de outra empresa, inativa ou inexistente. */
  obterEquipe(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeCanal | null>;
  /**
   * LEITURA: telefone do contato da sessão `conversaId` no canal `canalTipo` (valor gravado no rastro), na empresa do contexto. Para a tela
   * Conversas da Upp mostrar o número de conversas antigas; nada é gravado. Teto de 4 s para tudo. NUNCA lança: canal desconhecido ou sem
   * consulta (simulado), empresa sem token, recusa, tempo esgotado ou formato desconhecido dão `null`. Dado pessoal: nunca a log nem a auditoria.
   */
  consultarTelefoneDaSessao(ctx: ContextoAcesso, canalTipo: string, conversaId: string): Promise<string | null>;
}

export const CanaisApi = Symbol('CanaisApi');
