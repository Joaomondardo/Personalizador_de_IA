import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { RevogarSessoesUseCase } from '../application/use-cases/revogar-sessoes.use-case';

const de = (papel: 'MASTER' | 'UPP' | 'UPP_SEM_ACESSO' | 'CLIENTE_GESTOR') =>
  ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Teste', tenantId: randomUUID(), papel, requestId: 'teste' });

function montar() {
  const empresas = { revogarSessoes: vi.fn(async () => undefined) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const sessoes = { invalidarConta: vi.fn() };
  return { empresas, auditoria, sessoes, uc: new RevogarSessoesUseCase(empresas as never, auditoria as never, sessoes as never) };
}

describe('SEC-3: encerrar sessões de uma empresa é de MASTER concedido', () => {
  it.each(['UPP', 'UPP_SEM_ACESSO', 'CLIENTE_GESTOR'] as const)('papel %s recebe 403 e nada é encerrado, invalidado nem auditado', async (papel) => {
    const m = montar();
    await expect(m.uc.executar(de(papel), randomUUID())).rejects.toMatchObject({ status: 403 });
    expect(m.empresas.revogarSessoes).not.toHaveBeenCalled();
    expect(m.sessoes.invalidarConta).not.toHaveBeenCalled();
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('MASTER encerra, invalida o cache e audita', async () => {
    const m = montar();
    const tenant = randomUUID();
    await m.uc.executar(de('MASTER'), tenant);
    expect(m.empresas.revogarSessoes).toHaveBeenCalledTimes(1);
    expect(m.sessoes.invalidarConta).toHaveBeenCalledWith(tenant);
    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
  });
});
