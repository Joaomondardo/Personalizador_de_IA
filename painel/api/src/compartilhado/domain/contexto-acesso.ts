import { ehPapelUpp, type Papel, type PapelContexto } from './papeis';

export type Escopo = 'tenant' | 'global';

interface DadosContexto {
  tenantId: string | null;
  usuarioId: string | null;
  usuarioNome: string;
  papel: PapelContexto;
  escopo: Escopo;
  requestId: string;
}

/**
 * Quem está agindo e em qual escopo de dados (docs/architecture.md, seção 6). Imutável.
 * Escopo global só existe para MASTER e UPP, para rotinas do sistema (entrada por link, claim de jobs)
 * e nunca é escolhido por entrada do usuário.
 */
export class ContextoAcesso {
  readonly tenantId: string | null;
  readonly usuarioId: string | null;
  readonly usuarioNome: string;
  readonly papel: PapelContexto;
  readonly escopo: Escopo;
  readonly requestId: string;

  private constructor(d: DadosContexto) {
    this.tenantId = d.tenantId;
    this.usuarioId = d.usuarioId;
    this.usuarioNome = d.usuarioNome;
    this.papel = d.papel;
    this.escopo = d.escopo;
    this.requestId = d.requestId;
    Object.freeze(this);
  }

  /** Usuário autenticado. MASTER e UPP operam em escopo global; clientes, em escopo de tenant. */
  static deUsuario(d: {
    usuarioId: string;
    usuarioNome: string;
    tenantId: string;
    papel: Papel;
    requestId: string;
  }): ContextoAcesso {
    return new ContextoAcesso({
      ...d,
      escopo: ehPapelUpp(d.papel) ? 'global' : 'tenant',
    });
  }

  /** Rotina do sistema sem tenant definido: entrada por link, webhook, claim de jobs. */
  static sistema(requestId = 'sistema'): ContextoAcesso {
    return new ContextoAcesso({
      tenantId: null,
      usuarioId: null,
      usuarioNome: 'Sistema',
      papel: 'SISTEMA',
      escopo: 'global',
      requestId,
    });
  }

  /** Handler de job: reentra em escopo de tenant do job, nunca em global. */
  static doJob(tenantId: string, jobId: string): ContextoAcesso {
    return new ContextoAcesso({
      tenantId,
      usuarioId: null,
      usuarioNome: 'Sistema',
      papel: 'SISTEMA',
      escopo: 'tenant',
      requestId: `job:${jobId}`,
    });
  }

  /** Mesmo autor, agora restrito a um tenant (ex.: UPP agindo sobre uma empresa cliente). */
  paraTenant(tenantId: string): ContextoAcesso {
    return new ContextoAcesso({ ...this, tenantId, escopo: 'tenant' });
  }

  get ehGlobal(): boolean {
    return this.escopo === 'global';
  }

  get ehUpp(): boolean {
    return ehPapelUpp(this.papel);
  }

  /** TenantId obrigatório: falha cedo quando uma operação de tenant roda sem tenant. */
  exigirTenant(): string {
    if (!this.tenantId) throw new Error('Operação de tenant sem tenantId no contexto.');
    return this.tenantId;
  }
}
