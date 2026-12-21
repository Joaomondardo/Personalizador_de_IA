// `PATCH /tenants/:id/limite-visao`: só o administrador da Upp muda o limite de leitura de imagem, com auditoria (João, 21/12/2026).
// App inteiro sobre banco DESCARTÁVEL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { type AppDescartavel, chamar, cookieDaPessoa, cookieDeCliente, cookieRestrito, subirApp } from '../../acesso/tests/app-descartavel';
import { AlterarLimiteVisaoUseCase } from '../application/use-cases/alterar-limite-visao.use-case';

const MASTER = '900001';
const SEM_PAPEL = '900002';
let a: AppDescartavel;
let empresa: string;

const mudar = (cookie: string | undefined, corpo: unknown, id = empresa) => chamar(a, cookie, 'PATCH', `/tenants/${id}/limite-visao`, corpo);
const limite = async () => (await a.dono.query('SELECT limite_paginas_visao AS n FROM tenants WHERE id = $1', [empresa])).rows[0].n as number;
const auditoria = async () =>
  (await a.dono.query(`SELECT tenant_id, entidade_id, mudancas FROM audit_logs WHERE tipo = 'tenant.limite_visao_alterado' ORDER BY criado_em`)).rows;

beforeAll(async () => {
  a = await subirApp({ masters: [{ pessoaId: MASTER, rotulo: 'Administrador' }], quantidadeDeClientes: 1 });
  empresa = a.clientes[0]!;
}, 240_000);
afterAll(async () => a?.encerrar());

describe('PATCH /tenants/:id/limite-visao', () => {
  it('quem não é administrador não muda: pessoa da Upp sem o papel, sessão restrita, cliente e visitante', async () => {
    expect((await mudar(cookieDaPessoa(a, SEM_PAPEL), { limitePaginasVisao: 5 })).status).toBe(403);
    expect((await mudar(cookieRestrito(a), { limitePaginasVisao: 5 })).status).toBe(403);
    expect((await mudar(cookieDeCliente(a, empresa), { limitePaginasVisao: 5 })).status).toBe(403);
    expect((await mudar(undefined, { limitePaginasVisao: 5 })).status).toBe(401);
    expect(await limite()).toBe(100);
    expect(await auditoria()).toEqual([]);
  });

  // O papel UPP não nasce de nenhuma entrada hoje (papel-da-sessao.ts); a regra vale mesmo assim, sem depender da rota.
  it.each(['UPP', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR'] as const)('o caso de uso recusa %s', async (papel) => {
    const ctx = ContextoAcesso.deUsuario({ usuarioId: a.upp, usuarioNome: 'x', tenantId: empresa, papel, requestId: 'teste' });
    await expect(a.app.get(AlterarLimiteVisaoUseCase, { strict: false }).executar(ctx, empresa, 5)).rejects.toMatchObject({ status: 403 });
    expect(await limite()).toBe(100);
  });

  it('o administrador muda, a resposta e a consulta trazem o novo valor e a auditoria guarda antes e depois; zero é aceito', async () => {
    const cookie = cookieDaPessoa(a, MASTER);
    const r = await mudar(cookie, { limitePaginasVisao: 250 });
    expect(r).toMatchObject({ status: 200, corpo: { id: empresa, limitePaginasVisao: 250 } });
    expect((await chamar(a, cookie, 'GET', `/tenants/${empresa}`)).corpo).toMatchObject({ limitePaginasVisao: 250 });
    expect((await mudar(cookie, { limitePaginasVisao: 0 })).status).toBe(200);
    expect(await limite()).toBe(0);
    expect(await auditoria()).toEqual([
      { tenant_id: empresa, entidade_id: empresa, mudancas: { antes: { limitePaginasVisao: 100 }, depois: { limitePaginasVisao: 250 } } },
      { tenant_id: empresa, entidade_id: empresa, mudancas: { antes: { limitePaginasVisao: 250 }, depois: { limitePaginasVisao: 0 } } },
    ]);
  });

  it.each([[-1], [1.5], ['10'], [null], [10_001], [undefined]])('valor inválido (%s) é 400', async (v) => {
    expect((await mudar(cookieDaPessoa(a, MASTER), { limitePaginasVisao: v })).status).toBe(400);
  });

  it('empresa que não existe é 404; os dados da empresa do cliente não trazem o limite', async () => {
    expect((await mudar(cookieDaPessoa(a, MASTER), { limitePaginasVisao: 1 }, '00000000-0000-4000-8000-00000000dead')).status).toBe(404);
    const r = await chamar(a, cookieDeCliente(a, empresa), 'GET', '/tenants/atual/dados');
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.corpo)).not.toContain('limite');
  });
});
