import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import { type AlvoAuditoria, AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { ConhecimentoApi } from '../../../conhecimento/application/api/conhecimento.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { alvosDaBase, alvosDaEmpresa, alvosDoAgente, type LinhaDoRegistro, linhaDoRegistro } from '../services/linha-do-registro';

export interface PaginaDoRegistro {
  itens: LinhaDoRegistro[];
  proximoCursor: string | null;
}
export interface Pagina {
  limite?: number;
  cursor?: string;
}

/**
 * O registro do que foi feito numa empresa (DEV-361, 7.3). `audit_logs` só é lido em escopo global: o banco não separa as empresas aqui. Por isso
 * o filtro é montado só com ids já conferidos no contexto fechado da empresa, nunca com algo da consulta de quem chama.
 */
@Injectable()
export class ConsultarRegistroUseCase {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(ConhecimentoApi) private readonly conhecimento: ConhecimentoApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async daEmpresa(ctx: ContextoAcesso, empresaId: string, pagina: Pagina): Promise<PaginaDoRegistro> {
    const tenantId = (await this.empresas.contextoDaEmpresa(ctx, empresaId)).exigirTenant();
    return this.ler(ctx, tenantId, alvosDaEmpresa(tenantId), pagina);
  }

  async doAgente(ctx: ContextoAcesso, empresaId: string, agenteId: string, pagina: Pagina): Promise<PaginaDoRegistro> {
    const daEmpresa = await this.empresas.contextoDaEmpresa(ctx, empresaId);
    if ((await this.agentes.obterResumos(daEmpresa, [agenteId])).length === 0) throw new ErroNaoEncontrado('Não encontramos este agente.', 'AGENTE_NAO_ENCONTRADO');
    return this.ler(ctx, daEmpresa.exigirTenant(), alvosDoAgente(agenteId), pagina);
  }

  async daBase(ctx: ContextoAcesso, empresaId: string, baseId: string, pagina: Pagina): Promise<PaginaDoRegistro> {
    const daEmpresa = await this.empresas.contextoDaEmpresa(ctx, empresaId);
    await this.conhecimento.estadoParaTeste(daEmpresa, baseId); // 404 se a base não é da empresa
    return this.ler(ctx, daEmpresa.exigirTenant(), alvosDaBase(baseId), pagina);
  }

  private async ler(ctx: ContextoAcesso, tenantId: string, alvos: AlvoAuditoria[], { limite, cursor }: Pagina): Promise<PaginaDoRegistro> {
    const { itens, proximoCursor } = await this.auditoria.listar(ctx, { tenantId, alvos }, limite, cursor);
    return { itens: itens.map(linhaDoRegistro), proximoCursor };
  }
}
