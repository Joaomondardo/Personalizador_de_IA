import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { CifraCredenciais, decifrar } from '../../../compartilhado/infrastructure/cifra';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { ConsultarProvedoresUseCase } from '../application/use-cases/consultar-provedores.use-case';
import { ProvedoresPrismaRepository } from '../infrastructure/repositories/provedores.prisma-repository';
import { montarModelos } from '../domain/services/visoes-provedor';
import type { NovoProvedor } from '../application/ports/provedores-repositorio.port';

// Postgres real como painel_app. `providers` é global e compartilhada: escritas rodam numa
// transação desfeita, para não mudar quem recebe `chaveParaEmbedding` em testes paralelos.
class Desfazer extends Error {}

const upp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'teste-provedores' });
const cliente = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Cliente', tenantId: randomUUID(), papel: 'CLIENTE_GESTOR', requestId: 'teste-provedores' });
const SEGREDO = `sk-integracao-${randomBytes(6).toString('hex')}`;

let prisma: PrismaService;
let repo: ProvedoresPrismaRepository;
let cifra: CifraCredenciais;
let ambiente: ReturnType<typeof carregarAmbiente>;

async function desfeita(fn: (t: TransacaoCtx) => Promise<void>): Promise<void> {
  await expect(
    prisma.comContexto(upp, async (_tx, interna) => {
      await fn(interna.comoCtx());
      throw new Desfazer();
    }),
  ).rejects.toBeInstanceOf(Desfazer);
}

const novo = (extra: Partial<NovoProvedor> = {}): NovoProvedor => ({
  nome: `ZZ Teste ${randomUUID().slice(0, 8)}`,
  tipo: 'openai',
  credencialCifrada: cifra.cifrar(SEGREDO),
  credencialFinal: SEGREDO.slice(-4),
  modelos: montarModelos([{ id: 'gpt-5-mini', nome: 'GPT-5 mini', esforcos: ['low', 'medium'] }]),
  faixas: null,
  urlPrecos: 'https://openai.com/api/pricing/',
  ...extra,
});

beforeAll(async () => {
  ambiente = carregarAmbiente();
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  repo = new ProvedoresPrismaRepository(prisma);
  cifra = new CifraCredenciais(ambiente);
});

afterAll(async () => {
  await prisma?.onModuleDestroy();
});

describe('provedores (Postgres real)', () => {
  it('o que vai ao banco é o formato v1 do contrato e não contém a chave em claro', async () => {
    await desfeita(async (t) => {
      const criado = await repo.criar(upp, novo(), t);
      const [linha] = await prisma.executar(upp, t, (tx) =>
        tx.$queryRaw<Array<{ credencial_cifrada: string; credencial_final: string }>>`SELECT credencial_cifrada, credencial_final FROM providers WHERE id = ${criado.id}::uuid`,
      );
      expect(linha!.credencial_cifrada).toMatch(/^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
      expect(linha!.credencial_cifrada).not.toContain(SEGREDO);
      expect(decifrar(linha!.credencial_cifrada, ambiente.CHAVE_CREDENCIAIS)).toBe(SEGREDO);
      expect(linha!.credencial_final).toBe(SEGREDO.slice(-4));
    });
  });

  it('o seed traz o OpenAI (sem chave) e, em modo demonstração, o provedor de demonstração', async () => {
    const lista = await repo.listar(upp);
    const openai = lista.find((p) => p.tipo === 'openai' && p.nome === 'OpenAI');
    expect(openai?.modelos.map((m) => m.id)).toEqual(expect.arrayContaining(['gpt-5-mini', 'gpt-5']));
    expect(openai?.modelos.every((m) => typeof m.raciocinio === 'boolean' && Array.isArray(m.esforcos))).toBe(true);
    if (ambiente.MODO_DEMONSTRACAO) expect(lista.some((p) => p.tipo === 'demonstracao')).toBe(true);
  });

  it('faixas do Modelo de IA: gravam como JSON, voltam iguais, a Upp troca e apaga a tabela, e o provedor sem tabela devolve null (migração 0005)', async () => {
    await desfeita(async (t) => {
      const faixas = {
        economica: { modelo: 'gpt-5-mini', esforco: 'low' },
        equilibrada: { modelo: 'gpt-5-mini', esforco: 'medium' },
        avancada: { modelo: 'gpt-5-mini', esforco: 'medium' },
      };
      const semTabela = await repo.criar(upp, novo(), t);
      expect(semTabela.faixas).toBeNull();
      const { id, faixas: gravadas } = await repo.criar(upp, novo({ faixas }), t);
      expect(gravadas).toEqual(faixas);
      expect((await repo.obter(upp, id, t))!.faixas).toEqual(faixas);
      const trocada = { ...faixas, avancada: { modelo: 'gpt-5-mini', esforco: 'high' } };
      expect((await repo.atualizar(upp, id, { faixas: trocada }, t))!.faixas).toEqual(trocada);
      // Sem `faixas` no pedido, a tabela fica; `null` apaga.
      expect((await repo.atualizar(upp, id, { nome: 'ZZ outro nome' }, t))!.faixas).toEqual(trocada);
      expect((await repo.atualizar(upp, id, { faixas: null }, t))!.faixas).toBeNull();
      // Lixo no banco (formato que a API não grava) vira "sem tabela", sem quebrar a listagem.
      await prisma.executar(upp, t, (tx) => tx.$executeRaw`UPDATE providers SET faixas = '{"economica":"x"}'::jsonb WHERE id = ${id}::uuid`);
      expect((await repo.obter(upp, id, t))!.faixas).toBeNull();
    });
  });

  it('o seed traz a tabela de faixas do OpenAI, e o cliente a vê em listarDisponiveis', async () => {
    const openai = (await repo.listar(upp)).find((p) => p.tipo === 'openai' && p.nome === 'OpenAI');
    expect(openai?.faixas).toMatchObject({ economica: { modelo: expect.any(String) }, equilibrada: { modelo: expect.any(String) }, avancada: { modelo: expect.any(String) } });
    const ids = new Set(openai!.modelos.map((m) => m.id));
    for (const f of ['economica', 'equilibrada', 'avancada'] as const) expect(ids.has(openai!.faixas![f].modelo)).toBe(true);
  });

  it('atualizar troca credencial, modelos, ativo e apaga a credencial (remoção lógica)', async () => {
    await desfeita(async (t) => {
      const { id } = await repo.criar(upp, novo(), t);
      const trocado = (await repo.atualizar(upp, id, { credencialCifrada: cifra.cifrar('sk-outra-chave-5555'), credencialFinal: '5555', ativo: false, urlPrecos: '' }, t))!;
      expect(trocado).toMatchObject({ ativo: false, credencialFinal: '5555', urlPrecos: '' });
      expect(decifrar(trocado.credencialCifrada!, ambiente.CHAVE_CREDENCIAIS)).toBe('sk-outra-chave-5555');
      const removido = (await repo.atualizar(upp, id, { ativo: false, credencialCifrada: null, credencialFinal: null }, t))!;
      expect(removido).toMatchObject({ ativo: false, credencialCifrada: null, credencialFinal: null });
      expect(await repo.atualizar(upp, randomUUID(), { nome: 'x' }, t)).toBeNull();
    });
  });

  it('chaveParaEmbedding e listarDisponiveis com dados reais (cliente em escopo de tenant)', async () => {
    await desfeita(async (t) => {
      const consultas = new ConsultarProvedoresUseCase(repo, { ...ambiente, MODO_DEMONSTRACAO: false }, cifra);
      const ativo = await repo.criar(upp, novo({ nome: 'ZZ ativo com chave' }), t);
      const inativo = await repo.criar(upp, novo({ nome: 'ZZ inativo' }), t);
      await repo.atualizar(upp, inativo.id, { ativo: false }, t);

      // Se já existir outro OpenAI ativo com chave, ele vem antes (ordem de criação): o do teste vem por último.
      const emb = await consultas.chaveParaEmbedding(upp, t);
      expect(emb.modelo).toBe('text-embedding-3-small');
      expect(typeof emb.chave).toBe('string');

      const lista = await prisma.executar(cliente, t, () => repo.listarAtivos(cliente, t));
      const nomes = lista.map((p) => p.nome);
      expect(nomes).toContain('ZZ ativo com chave');
      expect(nomes).not.toContain('ZZ inativo');
      expect((await consultas.obterAtivo(cliente, ativo.id, t))?.temChave).toBe(true);
      expect(await consultas.obterAtivo(cliente, inativo.id, t)).toBeNull();
    });
  });

  it('o provedor de demonstração só aparece em listarDisponiveis com MODO_DEMONSTRACAO', async () => {
    await desfeita(async (t) => {
      const demo = await repo.criar(upp, novo({ nome: 'ZZ demo', tipo: 'demonstracao', credencialCifrada: null, credencialFinal: null }), t);
      for (const [modo, aparece] of [[false, false], [true, true]] as const) {
        const consultas = new ConsultarProvedoresUseCase(
          { ...repo, listarAtivos: () => repo.listarAtivos(upp, t), obter: repo.obter.bind(repo) } as unknown as ProvedoresPrismaRepository,
          { ...ambiente, MODO_DEMONSTRACAO: modo },
          cifra,
        );
        const ids = (await consultas.listarDisponiveis(cliente)).map((p) => p.id);
        expect(ids.includes(demo.id)).toBe(aparece);
      }
    });
  });
});
