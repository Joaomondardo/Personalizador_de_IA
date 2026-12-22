import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { ObterPerfilDisponivelUseCase } from '../application/use-cases/obter-perfil-disponivel.use-case';
import type { DefinicaoPerfil } from '../domain/perfil';
import { PerfisPrismaRepository } from '../infrastructure/repositories/perfis.prisma-repository';
import { perfilBase } from './fixtures';

// Postgres real como painel_app. `agent_profiles` é global e compartilhada com outros testes: tudo
// roda numa transação desfeita no fim. Para simular o cliente no meio da transação, o contexto do
// banco (RLS) é trocado com set_config, igual ao que o PrismaService faz ao abrir a transação.
class Desfazer extends Error {}

const tenantA = randomUUID();
const tenantB = randomUUID();
const upp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'teste-perfis' });
const clienteA = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'A', tenantId: tenantA, papel: 'CLIENTE_GESTOR', requestId: 'teste-perfis' });
const clienteB = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'B', tenantId: tenantB, papel: 'CLIENTE_GESTOR', requestId: 'teste-perfis' });

let prisma: PrismaService;
let repo: PerfisPrismaRepository;

function definicao(nome: string, extra: Partial<DefinicaoPerfil> = {}): DefinicaoPerfil {
  const { id: _i, todasEmpresas: _t, ...resto } = perfilBase();
  return { ...resto, nome: `ZZ ${nome} ${randomUUID().slice(0, 6)}`, ...extra };
}

async function desfeita(fn: (t: TransacaoCtx, comoCliente: (c: ContextoAcesso) => Promise<void>) => Promise<void>): Promise<void> {
  await expect(
    prisma.comContexto(upp, async (tx, interna) => {
      const comoCliente = async (c: ContextoAcesso) => {
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${c.tenantId ?? ''}, true), set_config('app.escopo', ${c.escopo}, true)`;
      };
      for (const [id, company] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
        await tx.$executeRaw`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES (${id}::uuid, ${`teste-perfis-${company}-${id.slice(0, 8)}`}, ${`Teste perfis ${company}`}, now())`;
      }
      await fn(interna.comoCtx(), comoCliente);
      throw new Desfazer();
    }),
  ).rejects.toBeInstanceOf(Desfazer);
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new PerfisPrismaRepository(prisma);
});

afterAll(async () => {
  await prisma?.onModuleDestroy();
});

describe('perfis (Postgres real)', () => {
  it('cria e lê o perfil com os JSON intactos; nasce indisponível às empresas', async () => {
    await desfeita(async (t) => {
      const def = definicao('criar');
      const criado = await repo.criar(upp, def, t);
      expect(criado).toMatchObject({ nome: def.nome, ativo: true, todasEmpresas: false, tenantIds: [] });
      const lido = (await repo.obterPorId(upp, criado.id, t))!;
      expect(lido.permissoes).toEqual(def.permissoes);
      expect(lido.habilidades).toEqual(def.habilidades);
      expect(lido.limites).toEqual(def.limites);
      expect(lido.regrasProtegidas).toEqual(def.regrasProtegidas);
      expect(lido.padroes).toEqual(def.padroes);
      expect((await repo.listarTodos(upp, t)).map((p) => p.id)).toContain(criado.id);
    });
  });

  it('atualizar substitui o conteúdo e desativar não apaga', async () => {
    await desfeita(async (t) => {
      const criado = await repo.criar(upp, definicao('atualizar'), t);
      const nova = definicao('atualizado', { ativo: false, funcao: 'Nova função', permissoes: { ...criado.permissoes, 'objetivo.respostas': 'oculto' } });
      const depois = (await repo.atualizar(upp, criado.id, nova, t))!;
      expect(depois).toMatchObject({ nome: nova.nome, ativo: false, funcao: 'Nova função' });
      expect(depois.permissoes['objetivo.respostas']).toBe('oculto');
      expect(await repo.obterPorId(upp, criado.id, t)).not.toBeNull();
      expect(await repo.atualizar(upp, randomUUID(), nova, t)).toBeNull();
    });
  });

  it('método do perfil: nasce vazio, grava e relê; atualizar sem o campo preserva; vazio apaga', async () => {
    await desfeita(async (t) => {
      const { metodo: _m, quandoUsar: _q, ...semMetodo } = definicao('metodo');
      const criado = await repo.criar(upp, semMetodo, t);
      expect(criado.metodo).toBe('');
      const metodo = `SENTINELA-METODO-${randomUUID()}\n# Passo\n---\ncom acentuação e 8000 caracteres no máximo`;
      const gravado = (await repo.atualizar(upp, criado.id, { ...semMetodo, metodo }, t))!;
      expect(gravado.metodo).toBe(metodo);
      expect((await repo.obterPorId(upp, criado.id, t))!.metodo).toBe(metodo);
      // PUT sem o campo (aba ou cliente antigo) não apaga o método.
      const outra = (await repo.atualizar(upp, criado.id, { ...semMetodo, funcao: 'Função nova' }, t))!;
      expect(outra).toMatchObject({ funcao: 'Função nova', metodo });
      expect((await repo.atualizar(upp, criado.id, { ...semMetodo, metodo: '' }, t))!.metodo).toBe('');
      // "Quando usar" (E4.8): grava o mapa, e a definição sem o campo preserva o que está gravado.
      expect(criado.quandoUsar).toEqual({});
      const quandoUsar = { transferir_para_equipe: 'Quando pedirem uma pessoa.' };
      expect((await repo.atualizar(upp, criado.id, { ...semMetodo, quandoUsar }, t))!.quandoUsar).toEqual(quandoUsar);
      expect((await repo.atualizar(upp, criado.id, semMetodo, t))!.quandoUsar).toEqual(quandoUsar);
    });
  });

  it('disponibilidade por empresa: todasEmpresas, vínculo individual, inativo e outra empresa', async () => {
    await desfeita(async (t, comoCliente) => {
      const geral = await repo.criar(upp, definicao('geral'), t);
      const soA = await repo.criar(upp, definicao('so-a'), t);
      const nenhuma = await repo.criar(upp, definicao('nenhuma'), t);
      const inativo = await repo.criar(upp, definicao('inativo', { ativo: false }), t);
      await repo.definirDisponibilidade(upp, geral.id, { todasEmpresas: true, tenantIds: [] }, t);
      await repo.definirDisponibilidade(upp, soA.id, { todasEmpresas: false, tenantIds: [tenantA] }, t);
      await repo.definirDisponibilidade(upp, inativo.id, { todasEmpresas: true, tenantIds: [tenantA] }, t);

      expect((await repo.obterPorId(upp, soA.id, t))?.tenantIds).toEqual([tenantA]);

      await comoCliente(clienteA);
      const idsA = (await repo.listarDisponiveis(clienteA, t)).map((p) => p.id);
      expect(idsA).toEqual(expect.arrayContaining([geral.id, soA.id]));
      expect(idsA).not.toContain(nenhuma.id);
      expect(idsA).not.toContain(inativo.id);
      expect((await repo.obterDisponivel(clienteA, soA.id, t))?.id).toBe(soA.id);
      expect(await repo.obterDisponivel(clienteA, nenhuma.id, t)).toBeNull();
      expect(await repo.obterDisponivel(clienteA, inativo.id, t)).toBeNull();

      await comoCliente(clienteB);
      const idsB = (await repo.listarDisponiveis(clienteB, t)).map((p) => p.id);
      expect(idsB).toContain(geral.id);
      expect(idsB).not.toContain(soA.id);
      expect(await repo.obterDisponivel(clienteB, soA.id, t)).toBeNull();
      expect(await repo.obterDisponivel(clienteB, randomUUID(), t)).toBeNull();
      // O vínculo de A não aparece para B (RLS de profile_tenants).
      expect((await repo.obterPorId(clienteB, soA.id, t))?.tenantIds).toEqual([]);
    });
  });

  it('catálogo (E1.1): situação, objetivos e obrigatórios gravam e relêem; PUT sem os campos preserva', async () => {
    await desfeita(async (t) => {
      const { situacaoCatalogo: _s, objetivos: _o, obrigatorios: _b, ...semCatalogo } = definicao('catalogo');
      const criado = await repo.criar(upp, semCatalogo, t);
      // Nasce em rascunho, sem objetivos e só com os obrigatórios fixos.
      expect(criado).toMatchObject({ situacaoCatalogo: 'RASCUNHO', objetivos: [], obrigatorios: ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'] });
      const objetivos = [{ id: 'qualificar', titulo: 'Qualificar contatos', descricao: 'Fictício', perguntas: [{ id: 'cliente-ideal', texto: 'Quem é o cliente ideal?', tipo: 'texto' as const }], exemplos: [] }];
      const gravado = (await repo.atualizar(upp, criado.id, { ...semCatalogo, situacaoCatalogo: 'PUBLICADO', objetivos, obrigatorios: ['identidade.nome', 'identidade.saudacao', 'horarios.faixas', 'conhecimento.bases'] }, t))!;
      expect(gravado).toMatchObject({ situacaoCatalogo: 'PUBLICADO', objetivos });
      expect(gravado.obrigatorios).toContain('conhecimento.bases');
      const depois = (await repo.atualizar(upp, criado.id, { ...semCatalogo, funcao: 'Outra' }, t))!;
      expect(depois).toMatchObject({ funcao: 'Outra', situacaoCatalogo: 'PUBLICADO', objetivos });
    });
  });

  it('catálogo do cliente: modelo em rascunho some da lista e da criação, mas segue servindo agentes existentes', async () => {
    await desfeita(async (t, comoCliente) => {
      const rascunho = await repo.criar(upp, definicao('rascunho', { situacaoCatalogo: 'RASCUNHO' }), t);
      await repo.definirDisponibilidade(upp, rascunho.id, { todasEmpresas: true, tenantIds: [] }, t);
      await comoCliente(clienteA);
      expect((await repo.listarDisponiveis(clienteA, t)).map((p) => p.id)).not.toContain(rascunho.id);
      expect(await repo.obterDisponivel(clienteA, rascunho.id, t, { noCatalogo: true })).toBeNull();
      expect((await repo.obterDisponivel(clienteA, rascunho.id, t))?.id).toBe(rascunho.id);
    });
  });

  it('PerfisApi.obterPerfil devolve só o contrato de PerfilAgente e null quando indisponível', async () => {
    await desfeita(async (t, comoCliente) => {
      const soA = await repo.criar(upp, definicao('api'), t);
      await repo.definirDisponibilidade(upp, soA.id, { todasEmpresas: false, tenantIds: [tenantA] }, t);
      const obter = new ObterPerfilDisponivelUseCase(repo);
      await comoCliente(clienteA);
      const perfil = (await obter.executar(clienteA, soA.id, t))!;
      expect(perfil.id).toBe(soA.id);
      expect(Object.keys(perfil).sort()).toEqual(
        ['ativo', 'cardsBase', 'descricao', 'funcao', 'habilidades', 'id', 'idioma', 'limites', 'metodo', 'nome', 'objetivos', 'obrigatorios', 'padroes', 'permissoes', 'quandoUsar', 'regrasProtegidas', 'selos', 'situacaoCatalogo', 'todasEmpresas'],
      );
      await comoCliente(clienteB);
      expect(await obter.executar(clienteB, soA.id, t)).toBeNull();
    });
  });

  it('substituir a lista de empresas remove os vínculos antigos e aceita lista vazia', async () => {
    await desfeita(async (t) => {
      const p = await repo.criar(upp, definicao('troca'), t);
      await repo.definirDisponibilidade(upp, p.id, { todasEmpresas: false, tenantIds: [tenantA, tenantB] }, t);
      expect((await repo.obterPorId(upp, p.id, t))?.tenantIds.sort()).toEqual([tenantA, tenantB].sort());
      const depois = await repo.definirDisponibilidade(upp, p.id, { todasEmpresas: true, tenantIds: [tenantB] }, t);
      expect(depois).toMatchObject({ todasEmpresas: true, tenantIds: [tenantB] });
      expect((await repo.definirDisponibilidade(upp, p.id, { todasEmpresas: false, tenantIds: [] }, t))?.tenantIds).toEqual([]);
      expect(await repo.definirDisponibilidade(upp, randomUUID(), { todasEmpresas: false, tenantIds: [] }, t)).toBeNull();
    });
  });

  it('empresa inexistente vira erro de validação (FK)', async () => {
    await expect(
      prisma.comContexto(upp, async (_tx, interna) => {
        const t = interna.comoCtx();
        const p = await repo.criar(upp, definicao('fk'), t);
        await repo.definirDisponibilidade(upp, p.id, { todasEmpresas: false, tenantIds: [randomUUID()] }, t);
      }),
    ).rejects.toMatchObject({ codigo: 'DADOS_INVALIDOS', campos: [{ campo: 'tenantIds' }] });
  });

  it('o cliente não consegue gravar vínculos de empresa (escrita só em escopo global)', async () => {
    await desfeita(async (t, comoCliente) => {
      const p = await repo.criar(upp, definicao('rls'), t);
      await comoCliente(clienteA);
      await expect(
        prisma.executar(clienteA, t, (tx) => tx.profileTenant.createMany({ data: [{ profileId: p.id, tenantId: tenantA }] })),
      ).rejects.toThrow();
    });
  });

  it('os dois perfis do seed existem e estão disponíveis à empresa demo', async () => {
    const todos = await repo.listarTodos(upp);
    const nomes = todos.map((p) => p.nome);
    expect(nomes).toEqual(expect.arrayContaining(['Atendimento geral', 'Pré-vendas']));
  });
});
