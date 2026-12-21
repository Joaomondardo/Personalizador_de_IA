import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { PapelContexto } from '../../../../compartilhado/domain/papeis';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { PerfilAgente, PerfilProjetado, ResultadoValidacaoPatch } from '../../domain/perfil';

export type {
  HabilidadeDoPerfil,
  MotivoViolacao,
  NivelPermissao,
  PerfilAgente,
  PerfilParaCliente,
  PerfilProjetado,
  RegraProtegida,
  ResultadoValidacaoPatch,
  ViolacaoPatch,
} from '../../domain/perfil';
/** Regra da pergunta obrigatória do objetivo (esteira por agente): o agente confere as respostas na validação de publicação. */
export { cardObrigatorioAgora, exigenciasNaoAtendidas, motivoDaCondicao, perguntaObrigatoriaAgora, respondida, respostasPeloId } from '../../domain/catalogo';
export type { CondicaoObrigatorio, ExigenciaDoObjetivo } from '../../domain/catalogo';

export interface PerfisApi {
  /**
   * `null` se o perfil não existe, está inativo ou não foi disponibilizado à empresa do contexto
   * (`todasEmpresas` ou linha em `profile_tenants`). Filtra por `ctx.tenantId`: quem cria agente em
   * nome de uma empresa (UPP) deve chamar com `ctx.paraTenant(empresaDoAgente)`.
   */
  obterPerfil(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<PerfilAgente | null>;
  /**
   * Catálogo (E1.1): como `obterPerfil`, mas `null` também se o agente do catálogo está em rascunho.
   * Use ao criar um agente a partir do catálogo; para agente que já existe, use `obterPerfil`.
   */
  obterModeloDoCatalogo(ctx: ContextoAcesso, perfilId: string, t?: TransacaoCtx): Promise<PerfilAgente | null>;
  /** Visão do perfil para o papel: MASTER e UPP veem tudo; clientes não veem o oculto. Função pura. */
  projetarParaPapel(perfil: PerfilAgente, papel: PapelContexto): PerfilProjetado;
  /** Além da interface mínima de docs/architecture.md (seção 4): remove do JSON de config os campos que o papel não pode ver. Função pura. */
  projetarConfig(perfil: PerfilAgente, papel: PapelContexto, config: Record<string, unknown>): Record<string, unknown>;
  /**
   * Valida um PATCH do rascunho (campos `"secao.campo"` → valor) contra as permissões e os limites
   * do perfil (PoliticaCampos). UPP e MASTER são isentos de permissão, não de limite. Função pura.
   * `atual` (obrigatório) é a config do rascunho antes do patch: sem ela não há como saber que habilidade foi
   * adicionada ou removida.
   */
  validarPatch(
    perfil: PerfilAgente,
    papel: PapelContexto,
    patch: Record<string, unknown>,
    atual: Record<string, unknown>,
  ): ResultadoValidacaoPatch;
  /**
   * Além da interface mínima (seção 4): aplica o patch já validado sobre `atual` e devolve a nova config. Para o cliente, as
   * habilidades ocultas que já estavam ativas são mantidas (ele não as vê, então não as remove). Função pura.
   */
  aplicarPatch(
    perfil: PerfilAgente,
    papel: PapelContexto,
    atual: Record<string, unknown>,
    patch: Record<string, unknown>,
  ): Record<string, unknown>;
}

export const PerfisApi = Symbol('PerfisApi');
