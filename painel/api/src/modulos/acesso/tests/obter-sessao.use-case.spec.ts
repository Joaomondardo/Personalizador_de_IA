import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ObterSessaoUseCase } from '../application/use-cases/obter-sessao.use-case';

const TENANT = randomUUID();
const ctx = (papel: 'MASTER' | 'UPP_SEM_ACESSO') => ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'n', tenantId: TENANT, papel, requestId: 'r' });
const uc = new ObterSessaoUseCase({ obterTenant: async () => ({ id: TENANT, nome: 'Upp', master: true }) } as never);

describe('U9: ObterSessaoUseCase', () => {
  it('devolve papel e assinada; assinada mantém a pessoa', async () => {
    expect(await uc.executar(ctx('MASTER'), { id: 'p-1', nome: 'Ana' }, true)).toMatchObject({ papel: 'MASTER', assinada: true, pessoa: { id: 'p-1', nome: 'Ana' } });
  });
  it('sem assinatura omite pessoa.id', async () => {
    const r = await uc.executar(ctx('UPP_SEM_ACESSO'), { id: 'p-1', nome: 'Ana' }, false);
    expect(r).toMatchObject({ papel: 'UPP_SEM_ACESSO', assinada: false, pessoa: { nome: 'Ana' } });
    expect(JSON.stringify(r)).not.toContain('p-1');
    expect((await uc.executar(ctx('UPP_SEM_ACESSO'), { id: 'p-1' }, false)).pessoa).toBeNull();
  });
});
