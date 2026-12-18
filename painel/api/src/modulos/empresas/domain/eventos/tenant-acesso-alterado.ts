import type { EventoDominio } from '../../../../compartilhado/domain/evento';

/** Emitido depois do commit quando a liberação ou o estado de uma empresa muda (o módulo acesso limpa o cache de sessões). */
export const EVENTO_TENANT_ACESSO_ALTERADO = 'tenant.acesso_alterado';

export function eventoTenantAcessoAlterado(tenantId: string, acessoHabilitado: boolean): EventoDominio {
  return { nome: EVENTO_TENANT_ACESSO_ALTERADO, tenantId, dados: { acessoHabilitado } };
}
