import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { ListarHabilidadesUseCase } from '../application/use-cases/listar-habilidades.use-case';
import { ValidarChavesUseCase } from '../application/use-cases/validar-chaves.use-case';
import { HabilidadesPrismaRepository } from '../infrastructure/repositories/habilidades.prisma-repository';

// Postgres real como painel_app. `skills` é compartilhada com outros testes: toda escrita roda numa
// transação que é desfeita no fim, então nada fica no banco nem aparece para quem roda em paralelo.
class Desfazer extends Error {}

const upp = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'teste-habilidades' });
const cliente = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Cliente', tenantId: randomUUID(), papel: 'CLIENTE_GESTOR', requestId: 'teste-habilidades' });

let prisma: PrismaService;
let repo: HabilidadesPrismaRepository;

async function desfeita(fn: (t: TransacaoCtx) => Promise<void>): Promise<void> {
  await expect(
    prisma.comContexto(upp, async (_tx, interna) => {
      await fn(interna.comoCtx());
      throw new Desfazer();
    }),
  ).rejects.toBeInstanceOf(Desfazer);
}

beforeAll(async () => {
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new HabilidadesPrismaRepository(prisma);
});

afterAll(async () => {
  await prisma?.onModuleDestroy();
});

describe('habilidades (Postgres real)', () => {
  it('lista o catálogo do seed ordenado, com as habilidades implementadas funcionais', async () => {
    const todas = await new ListarHabilidadesUseCase(repo).executar(upp);
    expect(todas.length).toBeGreaterThanOrEqual(13);
    expect(todas.map((h) => h.ordem)).toEqual([...todas.map((h) => h.ordem)].sort((a, b) => a - b));
    const funcionais = (await new ListarHabilidadesUseCase(repo).executar(upp, { apenasFuncionais: true })).map((h) => h.chave);
    expect(funcionais).toEqual(
      expect.arrayContaining(['consultar_base', 'consultar_contato', 'interpretar_datas', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato']),
    );
    expect(funcionais).not.toContain('acionar_api');
    const fase2 = todas.find((h) => h.chave === 'acionar_api')!;
    expect(fase2).toMatchObject({ fase: 2, implementada: false, tipo: 'escrita' });
  });

  it('a habilidade antiga transferir_atendimento não existe no catálogo: não sai em nenhuma listagem nem é aceita como chave', async () => {
    expect((await repo.listar(upp)).map((h) => h.chave)).not.toContain('transferir_atendimento');
    expect((await repo.listar(cliente)).map((h) => h.chave)).not.toContain('transferir_atendimento');
    expect((await repo.listarDaEmpresa(cliente)).map((h) => h.chave)).not.toContain('transferir_atendimento');
    const r = await new ValidarChavesUseCase(repo).executar(upp, ['transferir_atendimento']);
    expect(r.validas).toEqual([]);
  });

  it('o cliente (escopo de tenant) também consegue ler o catálogo, por dentro da Api', async () => {
    expect((await repo.listar(cliente)).length).toBeGreaterThanOrEqual(13);
  });

  it('validarChaves reflete o banco', async () => {
    const r = await new ValidarChavesUseCase(repo).executar(upp, ['consultar_base', 'acionar_api', 'inexistente_xyz']);
    expect(r.validas.map((h) => h.chave)).toEqual(['consultar_base']);
    expect(r.invalidas).toEqual([
      { chave: 'acionar_api', motivo: 'NAO_IMPLEMENTADA' },
      { chave: 'inexistente_xyz', motivo: 'INEXISTENTE' },
    ]);
  });

  it('atualizar muda habilitada, nome e descrição e nunca implementada', async () => {
    await desfeita(async (t) => {
      const antes = (await repo.obter(upp, 'consultar_mcp', t))!;
      const depois = (await repo.atualizar(upp, 'consultar_mcp', { habilitada: !antes.habilitada, nome: 'Nome de teste', descricao: 'Descrição de teste' }, t))!;
      expect(depois).toMatchObject({ habilitada: !antes.habilitada, nome: 'Nome de teste', descricao: 'Descrição de teste', implementada: antes.implementada, fase: antes.fase });
      expect((await new ValidarChavesUseCase(repo).executar(upp, ['consultar_mcp'])).validas).toHaveLength(0);
    });
    expect((await repo.obter(upp, 'consultar_mcp'))?.nome).not.toBe('Nome de teste');
  });

  it('chave inexistente devolve null', async () => {
    await desfeita(async (t) => {
      expect(await repo.atualizar(upp, 'nao_existe_xyz', { habilitada: false }, t)).toBeNull();
      expect(await repo.obter(upp, 'nao_existe_xyz', t)).toBeNull();
    });
  });
});
