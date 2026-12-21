import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { FonteDadosEmpresa } from '../../../empresas/application/api/empresas.api';
import type { ContatoParaPrompt, DadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';

export type { FonteDadosEmpresa } from '../../../empresas/application/api/empresas.api';
import type {
  AgenteResolvido,
  ModoSnapshot,
  ResumoAgente,
  SnapshotAcao,
  SnapshotCompilado,
  VersaoPublicada,
} from '../../domain/agente';

export type { ContatoParaPrompt };

export type {
  AgenteResolvido,
  MotivoPendencia,
  ModoSnapshot,
  PendenciaOpcao,
  ResumoAgente,
  SnapshotAcao,
  SnapshotCompilado,
  StatusAgente,
  VersaoPublicada,
} from '../../domain/agente';
export type {
  CampoPermissao,
  ConfigAgente,
  EsforcoRaciocinio,
  ManifestoExecucao,
  ModoEnvio,
  PresetTom,
} from '../../domain/config-agente';
export type { DadosEmpresaDoPrompt } from '../../domain/services/prompt-compiler';
export { CAMPOS_PERMISSAO, CAMPOS_COM_LIMITE, CHAVE_LIMITE_RESPOSTA } from '../../domain/config-agente';

export interface AgentesApi {
  /** Compila o rascunho atual do agente (PromptCompiler) e devolve config, prompt, manifesto e pendências. */
  compilarRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<SnapshotCompilado>;
  /** Versão publicada atual; `null` se o agente nunca foi publicado ou está arquivado. */
  obterVersaoPublicada(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<VersaoPublicada | null>;
  /**
   * Webhook por agente: acha o agente pelo uuid do endereço (`POST /webhooks/agent/:webhookId`), em escopo global de
   * sistema, sem filtro de empresa. `null` se o webhook não existe ou foi revogado. Devolve também o
   * canal e o estado: quem chama decide por `status` e `versaoPublicadaId` se responde (só PUBLICADO responde).
   */
  obterAgentePorWebhook(ctx: ContextoAcesso, webhookId: string, t?: TransacaoCtx): Promise<AgenteResolvido | null>;
  /**
   * Nome, estado e idade do webhook dos agentes (da empresa do contexto). Agente que não existe na empresa fica de fora do resultado.
   */
  obterResumos(ctx: ContextoAcesso, agenteIds: string[], t?: TransacaoCtx): Promise<ResumoAgente[]>;
  /**
   * Snapshot com o que o gateway de ações valida. Só atende `modo = 'producao'` (agent_versions, da empresa do contexto);
   * `null` se não existe ou é de outro tenant. Para `modo = 'teste'` devolve SEMPRE `null`: `test_snapshots` é do módulo
   * `teste`, então o módulo `acoes` deve perguntar ao `TesteApi` nesse modo.
   */
  obterSnapshotParaAcao(ctx: ContextoAcesso, snapshotId: string, modo: ModoSnapshot, t?: TransacaoCtx): Promise<SnapshotAcao | null>;
  /**
   * Marca o teste como válido para a identidade de comportamento `identidadeTestada` (`SnapshotCompilado.identidade`) junto com o
   * rascunho da empresa (EMP-4: mudar o rascunho da empresa deixa o agente "não testado"). Devolve `false` (sem marcar) se o comportamento
   * do rascunho mudou desde que o snapshot foi compilado, ou se `impressaoEmpresa` (de `impressaoEmpresaDoTeste`, lida antes de executar)
   * não é mais a do rascunho da empresa. Sem `impressaoEmpresa`, vale o rascunho da empresa de agora.
   */
  registrarTesteValido(ctx: ContextoAcesso, agenteId: string, identidadeTestada: string, t?: TransacaoCtx, impressaoEmpresa?: string): Promise<boolean>;
  /**
   * Texto padrão ATUAL de mensagem de problema do modelo do agente (sem espaços nas pontas); `null` se o modelo não tem texto, não está
   * disponível ou o agente não existe na empresa. O chat de teste usa quando a mensagem do rascunho está vazia (a mesma regra do atendimento).
   */
  problemaPadraoDoModelo(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<string | null>;
  /** Impressão do rascunho da empresa do contexto, como entra nas instruções do chat de teste (EMP-4). O chat lê antes de executar. */
  impressaoEmpresaDoTeste(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<string>;
  /**
   * Leitura: o agente (não arquivado, da empresa do contexto) tem um teste válido gravado para exatamente esta identidade de
   * comportamento e o rascunho da empresa de agora? Sobrevive a reinício da API (vem de `agents.teste_hash`). `false` se não existe,
   * está arquivado, a identidade difere ou o rascunho da empresa mudou depois do teste (EMP-4).
   */
  testeValidoPara(ctx: ContextoAcesso, agenteId: string, identidade: string, t?: TransacaoCtx): Promise<boolean>;
  /**
   * Dados da empresa do contexto, já formatados para o prompt (`dados` e `publicoAlvo`). Quem chama o motor manda o resultado a cada
   * execução: é assim que publicar a empresa muda o agente publicado sem republicar (P3). `fonte` (DEV-364, EMP-4): o atendimento real
   * lê a versão `publicado` (antes da 1ª publicação, só o nome interno da conta e os produtos); o chat de teste lê o `rascunho`. Lê a
   * cada chamada. Nunca vai a log. Com `contato`, `dados` ganha a subseção `### Contato atual` (nome e telefone completo, decisão de
   * 16/12/2026); sem ele, `dados` é o de sempre. Com `agora`, o horário de funcionamento ganha a linha `Situação agora` (aberta ou
   * fechada, no fuso da empresa), para o agente responder "está aberto agora?".
   */
  dadosEmpresaParaExecucao(ctx: ContextoAcesso, fonte: FonteDadosEmpresa, contato?: ContatoParaPrompt | null, t?: TransacaoCtx, agora?: Date): Promise<DadosEmpresaDoPrompt>;
}

export const AgentesApi = Symbol('AgentesApi');
