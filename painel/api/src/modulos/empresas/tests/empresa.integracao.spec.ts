import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TransacaoPrisma } from '../../../compartilhado/infrastructure/transacao.prisma';
import { EmpresasApiService } from '../application/api/empresas-api.service';
import { CriarEmpresaUseCase } from '../application/use-cases/criar-empresa.use-case';
import { companyValido } from '../domain/value-objects/company';
import { EmpresaPrismaRepository } from '../infrastructure/repositories/empresa.prisma-repository';

const sufixo = randomUUID().slice(0, 8);
const idNova = randomUUID();
const idA = randomUUID();
const idB = randomUUID();
const global = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Master', tenantId: idA, papel: 'MASTER', requestId: 'teste' });
const clienteA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Cliente A', tenantId: idA, papel: 'CLIENTE_GESTOR', requestId: 'teste' });
const clienteB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Cliente B', tenantId: idB, papel: 'CLIENTE_GESTOR', requestId: 'teste' });

let prisma: PrismaService;
let repo: EmpresaPrismaRepository;
let api: EmpresasApiService;
const ClienteSistema = ContextoAcesso.sistema('teste');
const criadasPeloUseCase: string[] = [];
let dono: pg.Client;

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new EmpresaPrismaRepository(prisma);
  api = new EmpresasApiService(repo, {} as never, {} as never);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, c] of [[idA, 'a'], [idB, 'b']] as const) {
    await dono.query(
      `INSERT INTO tenants (id, company, nome, acesso_habilitado, limite_agentes, atualizado_em) VALUES ($1, $2, $3, true, 3, now())`,
      [id, `teste-emp-${c}-${sufixo}`, `Teste Empresas ${c.toUpperCase()} ${sufixo}`],
    );
  }
});

afterAll(async () => {
  await dono?.query('DELETE FROM equipes WHERE tenant_id = ANY($1)', [[idA, idB]]);
  // Empresa criada pelo repositório nasce com o rascunho dos dados (DEV-364): ele sai antes da empresa.
  await dono?.query('DELETE FROM empresa_rascunhos WHERE tenant_id IN (SELECT id FROM tenants WHERE id = ANY($1) OR company LIKE $2)', [[idA, idB, idNova, ...criadasPeloUseCase], `teste-nova-${sufixo}%`]);
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1) OR company LIKE $2', [[idA, idB, idNova, ...criadasPeloUseCase], `teste-nova-${sufixo}%`]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('empresas (Postgres real)', () => {
  it('escopo global cria empresa desabilitada, com limite 0, e rejeita slug repetido', async () => {
    const nova = await repo.criar(global, { id: idNova, slug: `teste-nova-${sufixo}`, nome: 'Nova', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' });
    expect(nova).toMatchObject({ acessoHabilitado: false, limiteAgentes: 0, master: false, ativo: true });
    await expect(
      repo.criar(global, { id: randomUUID(), slug: `teste-nova-${sufixo}`, nome: 'Outra', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' }),
    ).rejects.toMatchObject({ codigo: 'SLUG_EM_USO' });
  });

  it('criar empresa: o uuid informado vira o id; uuid repetido é COMPANY_EM_USO; o servidor gera o slug', async () => {
    const uc = new CriarEmpresaUseCase(repo, new TransacaoPrisma(prisma), { registrar: async () => undefined } as never);
    const uuid = randomUUID();
    const nova = await uc.executar(global, { company: uuid.toUpperCase(), nome: `Nova Empresa Ação ${sufixo}`, setor: '', produtos: '', diferenciais: '', publicoAlvo: '' });
    criadasPeloUseCase.push(nova.id);
    expect(nova.slug).toMatch(/^nova-empresa-acao-[0-9a-f]+-[0-9a-f]{4}$/);
    expect(nova.id).toBe(uuid);
    await expect(uc.executar(global, { company: uuid, nome: 'Outra com mesmo uuid', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' })).rejects.toMatchObject({ codigo: 'COMPANY_EM_USO', status: 409 });
    await expect(uc.executar(global, { company: 'demo-alfa', nome: 'Slug no lugar do uuid', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' })).rejects.toMatchObject({ status: 400 });
    expect(companyValido(nova.id)).toBe(true);
    expect(nova.slug).not.toBe(nova.id);
  });

  it('item 12: o marcador de revogação nasce na época e só o relógio do app o move (nunca "now()" do banco)', async () => {
    const e = await repo.buscarPorId(global, idA);
    expect(e).not.toBeNull();
    const novo = randomUUID();
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'Marcador', now())`, [novo, `teste-marcador-${sufixo}`]);
    try {
      expect((await repo.buscarPorId(global, novo))!.sessoesValidasDesde.getTime()).toBe(0);
      const antes = Date.now();
      await repo.revogarSessoes(global, novo);
      const depois = Date.now();
      const marcador = (await repo.buscarPorId(global, novo))!.sessoesValidasDesde.getTime();
      expect(marcador).toBeGreaterThanOrEqual(antes - 5);
      expect(marcador).toBeLessThanOrEqual(depois + 5);
    } finally {
      await dono.query('DELETE FROM tenants WHERE id = $1', [novo]);
    }
  });

  it('RLS: o cliente não cria empresa nem altera a própria liberação ou limite (nem direto no repositório)', async () => {
    await expect(
      repo.criar(clienteA, { id: randomUUID(), slug: `teste-nova-${sufixo}-x`, nome: 'Invasão', setor: '', produtos: '', diferenciais: '', publicoAlvo: '' }),
    ).rejects.toBeTruthy();
    await expect(repo.atualizar(clienteA, idA, { limiteAgentes: 99, acessoHabilitado: false })).rejects.toMatchObject({ codigo: 'NAO_ENCONTRADO' });
    const depois = await repo.buscarPorId(global, idA);
    expect(depois).toMatchObject({ limiteAgentes: 3, acessoHabilitado: true });
  });

  it('o cliente lê só a própria empresa; a Upp lê todas, com busca por nome e contagem de usuários', async () => {
    expect(await repo.buscarPorId(clienteA, idA)).toMatchObject({ id: idA });
    expect(await repo.buscarPorId(clienteA, idB)).toBeNull();
    expect((await repo.listar(clienteA)).map((e) => e.id)).toEqual([idA]);

    const achadas = await repo.listar(global, `empresas a ${sufixo}`);
    expect(achadas.map((e) => e.id)).toEqual([idA]);
    const todas = await repo.listar(global, `Teste Empresas`);
    expect(todas.map((e) => e.id)).toEqual(expect.arrayContaining([idA, idB]));
  });

  it('dados da empresa: atualização parcial só mexe nos campos enviados', async () => {
    const e = await repo.atualizar(global, idB, { produtos: 'Celulares', nome: undefined });
    expect(e).toMatchObject({ produtos: 'Celulares', nomeInterno: `Teste Empresas B ${sufixo}`, limiteAgentes: 3 });
    await expect(repo.atualizar(global, randomUUID(), { produtos: 'x' })).rejects.toMatchObject({ codigo: 'NAO_ENCONTRADO' });
  });

  it('integração: grava só o texto cifrado; o resumo mostra apenas os 4 finais', async () => {
    const e = await repo.gravarIntegracao(global, idA, { uppchannelTokenCifrado: 'v1:aaa:bbb:ccc', uppchannelTokenFinal: 'WXYZ' });
    expect(e.integracao).toEqual({ uppchannelConfigurada: true, uppchannelTokenFinal: 'WXYZ' });
    expect(JSON.stringify(e)).not.toContain('v1:aaa');
    expect((await repo.lerSegredos(global, idA))?.uppchannelTokenCifrado).toBe('v1:aaa:bbb:ccc');
    const removido = await repo.gravarIntegracao(global, idA, { uppchannelTokenCifrado: null, uppchannelTokenFinal: null });
    expect(removido.integracao).toMatchObject({ uppchannelConfigurada: false, uppchannelTokenFinal: null });
  });

  it('equipes (leitura): isoladas por empresa; o cliente só enxerga as ativas da própria empresa', async () => {
    // A escrita de equipes saiu da API (a tabela vem do seed/Uppchannel): aqui a linha é inserida direto, como dono.
    const eqA = randomUUID();
    const eqB = randomUUID();
    await dono.query('INSERT INTO equipes (id, tenant_id, nome, uppchannel_id, ativa) VALUES ($1,$2,$3,$4,true),($5,$6,$7,$8,true)', [eqA, idA, 'Vendas', 'h-1', eqB, idB, 'Suporte', 'h-2']);
    expect((await repo.listarEquipes(clienteA, idA, true)).map((e) => e.id)).toEqual([eqA]);
    expect(await repo.listarEquipes(clienteA, idB, true)).toEqual([]);
    expect(await repo.buscarEquipe(clienteA, idA, eqB)).toBeNull();
    await dono.query('UPDATE equipes SET ativa=false WHERE id=$1', [eqA]);
    expect(await repo.listarEquipes(clienteA, idA, true)).toEqual([]);
    expect(await repo.listarEquipes(global, idA, false)).toHaveLength(1);
    expect(await repo.listarEquipes(clienteB, idA, false)).toEqual([]);
  });
});
