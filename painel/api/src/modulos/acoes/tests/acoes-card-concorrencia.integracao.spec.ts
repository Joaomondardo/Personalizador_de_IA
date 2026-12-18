import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { TravaPostgres } from '../../../compartilhado/infrastructure/trava-postgres';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { Canal, CanaisApi, ResultadoCriarCardCanal } from '../../canais/application/api/canais.api';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { RegistroAcao } from '../domain/acao';
import { CrmVinculoPrismaRepository } from '../infrastructure/repositories/crm-vinculo.prisma-repository';
import { pedido as pedidoBase, snapshotBase } from './fakes';

Logger.overrideLogger(false);

const tenantId = randomUUID();
const agenteId = randomUUID();
const snapshotId = randomUUID();
const sistema = ContextoAcesso.sistema('teste-card-concorrencia');
const CONFIG = { painel: { id: 'painel-9', nome: 'Vendas' }, etapas: [{ chave: 'novo', id: 'et-1', nome: 'Novo' }] };

let prisma: PrismaService;
let travas: TravaPostgres;
let dono: pg.Client;

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

interface Opcoes {
  atrasoMs?: number;
  /** Uma resposta por chamada ao canal, na ordem; depois da última, sucesso. */
  respostas?: Array<() => Promise<ResultadoCriarCardCanal>>;
}

/** Use case REAL (vínculos no Postgres, trava `pg_advisory_lock`); só o canal é dublê, com latência. */
function montar(opcoes: Opcoes = {}) {
  const registros: NovoRegistroAcao[] = [];
  let chamadas = 0;
  let simultaneas = 0;
  let maxSimultaneas = 0;
  const criarCard = vi.fn(async (): Promise<ResultadoCriarCardCanal> => {
    const n = chamadas++;
    simultaneas++;
    maxSimultaneas = Math.max(maxSimultaneas, simultaneas);
    try {
      await dormir(opcoes.atrasoMs ?? 0);
      const resposta = opcoes.respostas?.[n];
      return resposta ? await resposta() : { sucesso: true, detalhe: 'Card criado.', cardId: `card-${n + 1}` };
    } finally {
      simultaneas--;
    }
  });
  const canal = { tipo: CANAL_UPPCHANNEL, acoes: { criarCard } };
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const snapshot: SnapshotAcao = snapshotBase({ tenantId, agenteId, snapshotId, habilidades: ['criar_card_crm'], configAcoes: { criar_card_crm: CONFIG } });
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  consultaTeste.registrar({ obter: async () => ({ ...snapshot, modo: 'teste' }) });
  const uc = new ExecutarAcaoUseCase(
    { obterSnapshotParaAcao: vi.fn(async () => snapshot) } as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    { telefoneDoContatoEmAtendimento: vi.fn(async () => '+5548999990000'), contatoIdEmAtendimento: vi.fn(async () => 'contato-1') } as unknown as AtendimentoApi,
    { registrar: vi.fn(async () => undefined) } as unknown as AuditoriaApi,
    {
      inserir: async (_c, r) => (registros.push(r), true),
      buscarPorChave: async (_c, k) => {
        const r = registros.find((x) => x.tenantId === k.tenantId && x.snapshotId === k.snapshotId && x.conversaId === k.conversaId && x.acao === k.acao && x.requestId === k.requestId);
        return r ? ({ ...r, id: 'x', criadoEm: new Date() } as RegistroAcao) : null;
      },
      listarPorRequestId: async (_c, tid, rid) => registros.filter((x) => x.tenantId === tid && x.requestId === rid).map((r) => ({ ...r, id: 'x', criadoEm: new Date() }) as RegistroAcao),
      listar: async () => ({ itens: [], proximoCursor: null }),
    },
    { MODO_DEMONSTRACAO: false } as Ambiente,
    consultaTeste,
    new EstrategiaAcaoFactory(),
    travas,
    new CrmVinculoPrismaRepository(prisma),
  );
  return { uc, criarCard, registros, maxSimultaneas: () => maxSimultaneas };
}

type M = ReturnType<typeof montar>;
/** Cada chamada é uma execução diferente do agente (`requestId` novo): é o caso de duas mensagens juntas. */
const criar = (m: M, conversaId: string, extra: Record<string, unknown> = {}) =>
  m.uc.executar(sistema, pedidoBase({ tenantId, agenteId, snapshotId, conversaId, acao: 'criar_card_crm', parametros: { titulo: 'Lead', etapa_id: 'et-1' }, ...extra }));

const vinculos = async (conversaId: string) =>
  (await dono.query('SELECT card_id, simulado FROM crm_card_vinculos WHERE tenant_id = $1 AND conversa_id = $2', [tenantId, conversaId])).rows as Array<{ card_id: string; simulado: boolean }>;

beforeAll(async () => {
  const ambiente = carregarAmbiente();
  prisma = new PrismaService(ambiente);
  await prisma.onModuleInit();
  travas = new TravaPostgres(ambiente);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [tenantId, `teste-card-${tenantId.slice(0, 8)}`, 'Teste card concorrente']);
});

afterAll(async () => {
  await dono?.query('DELETE FROM crm_card_vinculos WHERE tenant_id = $1', [tenantId]);
  await dono?.query('DELETE FROM tenants WHERE id = $1', [tenantId]);
  await dono?.end();
  await travas?.onModuleDestroy();
  await prisma?.onModuleDestroy();
});

describe('criar_card_crm concorrente (Postgres real, trava por conversa)', () => {
  it('duas criações juntas na MESMA conversa: o canal recebe UMA criação, as duas terminam e existe um vínculo', async () => {
    const m = montar({ atrasoMs: 400 });
    const conversa = `conv-${randomUUID()}`;
    const [a, b] = await Promise.all([criar(m, conversa), criar(m, conversa)]);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(a.sucesso).toBe(true);
    expect(b.sucesso).toBe(true);
    // Uma criou; a outra recebeu o mesmo resultado do caso sequencial ("já existe card").
    expect([a.detalhe, b.detalhe].filter((d) => /Já existe um card/.test(d))).toHaveLength(1);
    expect(await vinculos(conversa)).toEqual([{ card_id: 'card-1', simulado: false }]);
  });

  it('várias criações juntas (5) na mesma conversa: ainda UMA criação no canal', async () => {
    const m = montar({ atrasoMs: 150 });
    const conversa = `conv-${randomUUID()}`;
    const r = await Promise.all(Array.from({ length: 5 }, () => criar(m, conversa)));
    expect(r.every((x) => x.sucesso)).toBe(true);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(await vinculos(conversa)).toHaveLength(1);
  });

  it('conversas DIFERENTES não se bloqueiam: as duas chamadas ao canal correm ao mesmo tempo', async () => {
    const m = montar({ atrasoMs: 700 });
    const c1 = `conv-${randomUUID()}`;
    const c2 = `conv-${randomUUID()}`;
    const inicio = Date.now();
    const [a, b] = await Promise.all([criar(m, c1), criar(m, c2)]);
    const gasto = Date.now() - inicio;
    expect(a.sucesso && b.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledTimes(2);
    expect(m.maxSimultaneas()).toBe(2);
    expect(gasto).toBeLessThan(1_400); // em série seriam 1,4 s ou mais
    expect(await vinculos(c1)).toHaveLength(1);
    expect(await vinculos(c2)).toHaveLength(1);
  });

  it('a trava é solta quando o canal falha (resposta de erro ou exceção): a tentativa seguinte consegue criar', async () => {
    const m = montar({
      respostas: [
        async () => ({ sucesso: false, detalhe: 'Falha no Uppchannel.' }),
        async () => {
          throw new Error('rede caiu');
        },
      ],
    });
    const conversa = `conv-${randomUUID()}`;
    const falhou = await criar(m, conversa);
    expect(falhou.sucesso).toBe(false);
    const excecao = await criar(m, conversa);
    expect(excecao.sucesso).toBe(false);
    expect(await vinculos(conversa)).toHaveLength(0);
    const ok = await criar(m, conversa);
    expect(ok.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledTimes(3);
    expect(await vinculos(conversa)).toEqual([{ card_id: 'card-3', simulado: false }]);
  });

  it('a falha do canal da primeira não impede a segunda concorrente: ela espera, não acha vínculo e cria', async () => {
    const m = montar({ atrasoMs: 200, respostas: [async () => ({ sucesso: false, detalhe: 'Falha no Uppchannel.' })] });
    const conversa = `conv-${randomUUID()}`;
    const [a, b] = await Promise.all([criar(m, conversa), criar(m, conversa)]);
    expect([a.sucesso, b.sucesso].sort()).toEqual([false, true]);
    expect(m.criarCard).toHaveBeenCalledTimes(2);
    expect(await vinculos(conversa)).toHaveLength(1);
  });

  it('modo teste (simulado): grava o vínculo fictício, não chama o canal e a segunda concorrente vê "já existe"', async () => {
    const m = montar({ atrasoMs: 100 });
    const conversa = `conv-${randomUUID()}`;
    const [a, b] = await Promise.all([criar(m, conversa, { modo: 'teste' }), criar(m, conversa, { modo: 'teste' })]);
    expect(a).toMatchObject({ sucesso: true, simulada: true });
    expect(b).toMatchObject({ sucesso: true, simulada: true });
    expect(m.criarCard).not.toHaveBeenCalled();
    const linhas = await vinculos(conversa);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ simulado: true });
    expect(linhas[0]!.card_id).toMatch(/^teste-/);
    // O vínculo fictício não bloqueia o real (chave separa `simulado`).
    const real = await criar(m, conversa);
    expect(real.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(await vinculos(conversa)).toHaveLength(2);
  });
});
