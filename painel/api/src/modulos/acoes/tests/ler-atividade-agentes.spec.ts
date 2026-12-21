import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FUSO_EMPRESA_PADRAO } from '../../../compartilhado/domain/horario-empresa';
import type { AcaoLogRepositorio } from '../application/ports/acao-log-repositorio.port';
import type { AtividadeAgentesRepositorio } from '../application/ports/atividade-agentes-repositorio.port';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { RECUSA_SEM_ACESSO, type DadosAtividade } from '../domain/atividade-agentes';
import { normalizarRespostas, type PerguntaObjetivo } from '../../perfis/domain/catalogo';
import { agenteId, ctxSistema, montar, pedido, snapshotBase, tenantId } from './fakes';

const CHAVE = 'ler_atividade_agentes' as const;
const AGORA = new Date('2026-12-21T17:30:00Z');
const VENDAS = randomUUID();
const SUPORTE = randomUUID();
const NOVO = randomUUID();
const DESDE = new Date('2026-01-01T00:00:00Z');

function repositorio(mudancas: Partial<AtividadeAgentesRepositorio> = {}) {
  return {
    agentes: vi.fn(async () => [
      { id: VENDAS, nome: 'Vendas', publicadoDesde: DESDE, gestor: false, arquivado: false },
      { id: SUPORTE, nome: 'Suporte', publicadoDesde: DESDE, gestor: false, arquivado: false },
      { id: NOVO, nome: 'Novo', publicadoDesde: null, gestor: false, arquivado: false },
      { id: agenteId, nome: 'Gestor', publicadoDesde: DESDE, gestor: true, arquivado: false },
    ]),
    rastro: vi.fn(async () => ({ total: { conversas_atendidas: 9, problemas: 1 }, porAgente: new Map([[VENDAS, { conversas_atendidas: 10, problemas: 1 }]]) })),
    acoes: vi.fn(async () => ({ total: { transferencias: 3, conclusoes: 4, cards_criados: 0 }, porAgente: new Map([[VENDAS, { transferencias: 3, conclusoes: 4, cards_criados: 0 }]]) })),
    consumo: vi.fn(async () => ({ total: { tokens_ia: 1000 }, porAgente: new Map([[VENDAS, { tokens_ia: 1000 }]]) })),
    diasDeGuarda: vi.fn(async () => ({ rastro: 90, acoes: 365, consumo: 365 })),
    ...mudancas,
  };
}

interface Opcoes { respostas?: Record<string, unknown>; repo?: ReturnType<typeof repositorio>; demo?: boolean; habilidades?: string[]; modo?: 'producao' | 'teste'; logs?: AcaoLogRepositorio }
function preparar(o: Opcoes = {}) {
  const snapshot = snapshotBase({ modo: o.modo ?? 'producao', habilidades: o.habilidades ?? [CHAVE], respostas: { 'quem-pode': 'Dona: (48) 99999-0000', 'periodo-padrao': 'Ontem', ...o.respostas } });
  const repo = o.repo ?? repositorio();
  const m = montar({ snapshot, demo: o.demo, estrategias: new EstrategiaAcaoFactory(repo), ...(o.logs ? { repositorio: o.logs } : {}) });
  m.consultaTeste.registrar({ obter: async () => snapshot });
  const ler = (parametros: Record<string, string> = {}, extra = {}) => m.uc.executar(ctxSistema, pedido({ acao: CHAVE, parametros, modo: o.modo ?? 'producao', ...extra }));
  return { ...m, repo, ler };
}
const argumentos = (f: unknown) => vi.mocked(f as (...a: unknown[]) => unknown).mock.calls[0]!;
const numeros = (r: { dados: unknown }) => r.dados as Extract<DadosAtividade, { situacao: 'ok' }>;

beforeEach(() => { vi.useFakeTimers({ now: AGORA, toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('guarda de acesso (GA-1)', () => {
  it('telefone da lista recebe os números', async () => {
    const { ler } = preparar();
    const r = await ler();
    expect(r.sucesso).toBe(true);
    expect(numeros(r).periodo.total.conversas_atendidas).toBe(9);
  });

  it.each([
    ['fora da lista', '+5548911112222', undefined],
    ['mesmo número com outro DDD', '+5547999990000', undefined],
    ['conversa sem telefone', null, undefined],
    ['lista vazia', '+5548999990000', ''],
    ['lista sem DDD', '+5548999990000', '99999-0000'],
  ])('sem acesso (%s): só a recusa aprovada, e nenhuma tabela é lida', async (_n, telefone, quemPode) => {
    const p = preparar(quemPode === undefined ? {} : { respostas: { 'quem-pode': quemPode } });
    p.atendimento.telefoneDoContatoEmAtendimento.mockResolvedValue(telefone);
    const r = await p.ler();
    expect(r).toMatchObject({ sucesso: true, dados: { situacao: 'sem_acesso', resposta: RECUSA_SEM_ACESSO } });
    expect(Object.keys(r.dados as object).sort()).toEqual(['resposta', 'situacao']);
    for (const f of Object.values(p.repo)) expect(f).not.toHaveBeenCalled();
  });

  it('o texto da recusa é o aprovado pelo João em 21/12', () => {
    expect(RECUSA_SEM_ACESSO).toBe('Desculpe, não posso passar os números do atendimento por aqui. Se você precisa deles, peça para a empresa incluir o seu telefone na lista de quem pode conversar comigo.');
  });

  it('falha ao ler o telefone nega o acesso', async () => {
    const p = preparar();
    p.atendimento.telefoneDoContatoEmAtendimento.mockRejectedValue(new Error('fila fora do ar'));
    expect((await p.ler()).dados).toMatchObject({ situacao: 'sem_acesso' });
    expect(p.repo.rastro).not.toHaveBeenCalled();
  });

  it('o modelo não consegue informar o telefone nem a empresa: parâmetro desconhecido é recusado', async () => {
    const { ler, repo } = preparar();
    for (const extra of [{ telefone: '48999990000' }, { tenant_id: randomUUID() }, { acesso: 'liberado' }] as unknown as Record<string, string>[]) expect(await ler(extra)).toMatchObject({ sucesso: false, repetivel: true });
    expect(repo.agentes).not.toHaveBeenCalled();
  });

  it('a demonstração também confere o telefone', async () => {
    const p = preparar({ demo: true });
    p.atendimento.telefoneDoContatoEmAtendimento.mockResolvedValue('+5548911112222');
    expect((await p.ler()).dados).toMatchObject({ situacao: 'sem_acesso' });
  });

  it('no painel Testar o usuário logado da empresa vê os números, sem telefone na lista', async () => {
    const p = preparar({ modo: 'teste', respostas: { 'quem-pode': '' } });
    const r = await p.ler();
    expect(numeros(r).periodo.total.conversas_atendidas).toBe(9);
    expect(p.atendimento.telefoneDoContatoEmAtendimento).not.toHaveBeenCalled();
  });

  it('nem a resposta nem o histórico guardam telefone', async () => {
    const p = preparar();
    const r = await p.ler();
    expect(JSON.stringify([r, p.registros])).not.toMatch(/99999|9999-?0000/);
  });
});

describe('habilidade e empresa', () => {
  it('sem a habilidade na versão publicada, recusa', async () => {
    const p = preparar({ habilidades: ['consultar_base'] });
    expect(await p.ler()).toMatchObject({ sucesso: false, dados: null });
    expect(p.repo.agentes).not.toHaveBeenCalled();
  });

  it('versão de outra empresa é recusada antes de ler', async () => {
    const p = preparar();
    expect(await p.ler({}, { tenantId: randomUUID() })).toMatchObject({ sucesso: false, dados: null });
    expect(p.repo.agentes).not.toHaveBeenCalled();
  });

  it('todas as leituras levam a empresa do pedido no contexto', async () => {
    const p = preparar();
    await p.ler();
    for (const f of [p.repo.agentes, p.repo.rastro, p.repo.acoes, p.repo.consumo]) expect(argumentos(f)[0]).toMatchObject({ tenantId });
  });

  it('não depende do Uppchannel: nenhuma credencial é lida', async () => {
    const p = preparar();
    expect((await p.ler()).sucesso).toBe(true);
    expect(p.canais.obterCredenciais).not.toHaveBeenCalled();
  });

  it('é limitada a 3 leituras por execução', async () => {
    const { ler } = preparar();
    const requestId = 'req-limite';
    for (let i = 0; i < 3; i++) expect((await ler({}, { requestId })).sucesso).toBe(true);
    expect((await ler({}, { requestId })).sucesso).toBe(false);
  });
});

describe('zero, parcial e indisponível', () => {
  it('zero medido é 0; agente nunca publicado é nulo, com o motivo', async () => {
    const d = numeros(await preparar().ler()).periodo;
    expect(d.agentes.find((a) => a.nome === 'Suporte')).toEqual({ nome: 'Suporte', conversas_atendidas: 0, transferencias: 0, conclusoes: 0, problemas: 0, cards_criados: 0, tokens_ia: 0 });
    expect(d.agentes.find((a) => a.nome === 'Novo')).toEqual({ nome: 'Novo', situacao: 'nao_publicado_no_periodo', conversas_atendidas: null, transferencias: null, conclusoes: null, problemas: null, cards_criados: null, tokens_ia: null });
    expect(d.fontes.rastro).toEqual({ estado: 'completo' });
  });

  it('o próprio Gestor não entra na conta, e o resultado diz isso', async () => {
    const d = numeros(await preparar().ler());
    expect(d.periodo.agentes.map((a) => a.nome)).not.toContain('Gestor');
    expect(d.gestores_fora_da_conta).toBe(1);
  });

  it('fonte que falha fica indisponível, com nulo, e as outras seguem', async () => {
    const repo = repositorio({ acoes: vi.fn(async () => { throw new Error('tempo esgotado'); }) });
    const d = numeros(await preparar({ repo }).ler()).periodo;
    expect(d.fontes.acoes).toEqual({ estado: 'indisponivel', motivo: 'falha_na_leitura' });
    expect(d.total).toMatchObject({ transferencias: null, conclusoes: null, cards_criados: null, conversas_atendidas: 9 });
    expect(d.agentes[0]).toMatchObject({ nome: 'Vendas', transferencias: null, conversas_atendidas: 10 });
  });

  it('todas as fontes falhando não vira sucesso com números', async () => {
    const quebra = vi.fn(async () => { throw new Error('x'); });
    const r = await preparar({ repo: repositorio({ rastro: quebra, acoes: quebra, consumo: quebra }) }).ler();
    expect(r).toMatchObject({ sucesso: false, dados: null });
  });

  it('período que começa antes da guarda é parcial, com a data mais antiga, e só lê dali em diante', async () => {
    const p = preparar();
    const d = numeros(await p.ler({ inicio: '2026-09-01', fim: '2026-10-31' })).periodo;
    expect(d.fontes.rastro).toEqual({ estado: 'parcial', motivo: 'guarda', dados_desde: '2026-09-23' });
    expect(d.fontes.acoes).toEqual({ estado: 'completo' });
    expect(argumentos(p.repo.rastro)[2]).toMatchObject({ de: new Date('2026-09-23T03:00:00Z') });
  });

  it('período inteiro fora da guarda é indisponível, nunca zero, e nem consulta a tabela', async () => {
    const p = preparar();
    const d = numeros(await p.ler({ inicio: '2026-07-01', fim: '2026-07-31' })).periodo;
    expect(d.fontes.rastro).toEqual({ estado: 'indisponivel', motivo: 'fora_da_guarda', dados_desde: '2026-09-23' });
    expect(d.total.conversas_atendidas).toBeNull();
    expect(p.repo.rastro).not.toHaveBeenCalled();
  });

  it('período em andamento é parcial', async () => {
    const d = numeros(await preparar().ler({ periodo: 'hoje' })).periodo;
    expect(d).toMatchObject({ em_andamento: true, fontes: { rastro: { estado: 'parcial', motivo: 'em_andamento' } } });
  });

  it('nenhum agente publicado: total nulo, não zero', async () => {
    const repo = repositorio({ agentes: vi.fn(async () => [{ id: NOVO, nome: 'Novo', publicadoDesde: null, gestor: false, arquivado: false }]) });
    const d = numeros(await preparar({ repo }).ler()).periodo;
    expect(d.total.conversas_atendidas).toBeNull();
    expect(repo.rastro).not.toHaveBeenCalled();
  });
});

describe('período, comparação e filtro de agentes', () => {
  it('sem pedir nada, usa o período da resposta do cliente; o pedido na conversa vale mais', async () => {
    const { ler } = preparar({ respostas: { 'periodo-padrao': 'op-2' } });
    expect(numeros(await ler()).periodo.nome).toBe('ultimos_7_dias');
    expect(numeros(await ler({ periodo: 'ontem' })).periodo.nome).toBe('ontem');
  });

  it('com as respostas guardadas pelo id, período e comparação seguem as opções do Gestor de Relatórios do seed', async () => {
    const seed = await import(pathToFileURL(join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs')).href);
    const objetivos: Array<{ id: string; perguntas: PerguntaObjetivo[] }> = seed.perfisDeProducao().find((p: { chave: string }) => p.chave === 'catalogo-gestor-relatorios').objetivos;
    const esperado: Record<string, [string, string, string]> = {
      Ontem: ['ontem', '2026-12-20', '2026-12-19'],
      'Últimos 7 dias': ['ultimos_7_dias', '2026-12-14', '2026-12-07'],
      'Mês atual': ['mes_atual', '2026-12-01', '2026-11-01'],
    };
    for (const { id, perguntas } of objetivos) {
      const opcoes = perguntas.find((p) => p.id === 'periodo-padrao')!.opcoes!;
      expect(opcoes.map((o) => o.texto), id).toEqual(Object.keys(esperado));
      for (const { id: idOpcao, texto } of opcoes) {
        const [nome, inicio, inicioAnterior] = esperado[texto]!;
        for (const resposta of [idOpcao, texto]) {
          // Como o painel grava hoje: a resposta passa pela normalização para o id.
          const respostas = normalizarRespostas({ 'periodo-padrao': resposta, 'comparar-anterior': true }, perguntas);
          expect(respostas).toEqual({ 'periodo-padrao': idOpcao, 'comparar-anterior': true });
          for (const r of [respostas, { 'periodo-padrao': texto, 'comparar-anterior': true }]) {
            const d = numeros(await preparar({ respostas: r }).ler());
            expect(d.periodo).toMatchObject({ nome, inicio });
            expect(d.periodo_anterior).toMatchObject({ nome, inicio: inicioAnterior });
          }
        }
      }
    }
  });

  it('sem resposta de período, usa os últimos 7 dias', async () => {
    expect(numeros(await preparar({ respostas: { 'periodo-padrao': undefined } }).ler()).periodo.nome).toBe('ultimos_7_dias');
  });

  it('compara quando a resposta é sim ou quando o gestor pede', async () => {
    expect(numeros(await preparar().ler()).periodo_anterior).toBeUndefined();
    expect(numeros(await preparar({ respostas: { 'comparar-anterior': true } }).ler()).periodo_anterior).toMatchObject({ inicio: '2026-12-19' });
    expect(numeros(await preparar().ler({ comparar: 'sim' })).periodo_anterior).toMatchObject({ inicio: '2026-12-19' });
    expect(numeros(await preparar({ respostas: { 'comparar-anterior': true } }).ler({ comparar: 'nao' })).periodo_anterior).toBeUndefined();
  });

  it('período inválido pode ser corrigido pelo modelo e não gasta a consulta', async () => {
    const p = preparar();
    expect(await p.ler({ periodo: 'ano passado' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(p.registros).toHaveLength(0);
  });

  it('só os agentes escolhidos pela empresa; nome que não existe é informado', async () => {
    const p = preparar({ respostas: { 'agentes-incluidos': 'vendas, Cobrança' } });
    const d = numeros(await p.ler());
    expect(d.periodo.agentes.map((a) => a.nome)).toEqual(['Vendas']);
    expect(d.agentes_nao_encontrados).toEqual(['Cobrança']);
    expect(argumentos(p.repo.rastro)[1]).toEqual([VENDAS]);
  });

  it('nenhum dos escolhidos existe: não cai para "todos"', async () => {
    const p = preparar({ respostas: { 'agentes-incluidos': 'Cobrança' } });
    const d = numeros(await p.ler());
    expect(d.periodo.agentes).toEqual([]);
    expect(d.periodo.total.conversas_atendidas).toBeNull();
  });

  it('muitos agentes: devolve os 30 de mais conversas e diz quantos ficaram de fora', async () => {
    const lista = Array.from({ length: 35 }, (_, i) => ({ id: randomUUID(), nome: `Agente ${i}`, publicadoDesde: DESDE, gestor: false, arquivado: false }));
    const porAgente = new Map(lista.map((a, i) => [a.id, { conversas_atendidas: i, problemas: 0 }]));
    const repo = repositorio({ agentes: vi.fn(async () => lista), rastro: vi.fn(async () => ({ total: { conversas_atendidas: 500, problemas: 0 }, porAgente })) });
    const d = numeros(await preparar({ repo }).ler()).periodo;
    expect(d.agentes).toHaveLength(30);
    expect(d.agentes[0]!.nome).toBe('Agente 34');
    expect(d.agentes_omitidos).toBe(5);
  });

  it('agente arquivado só aparece se trabalhou no período', async () => {
    const repo = repositorio({
      agentes: vi.fn(async () => [
        { id: VENDAS, nome: 'Vendas', publicadoDesde: DESDE, gestor: false, arquivado: true },
        { id: SUPORTE, nome: 'Suporte', publicadoDesde: DESDE, gestor: false, arquivado: true },
      ]),
    });
    expect(numeros(await preparar({ repo }).ler()).periodo.agentes.map((a) => a.nome)).toEqual(['Vendas']);
  });

  it('diz quando leu e o fuso', async () => {
    expect(numeros(await preparar().ler())).toMatchObject({ coletado_em: '2026-12-21T17:30:00.000Z', fuso: FUSO_EMPRESA_PADRAO });
  });

  it('só a demonstração lê registros simulados, e o resultado diz que é demonstração', async () => {
    const real = preparar();
    await real.ler();
    expect(argumentos(real.repo.rastro)[2]).toMatchObject({ comSimulados: false });
    const demo = preparar({ demo: true });
    expect(numeros(await demo.ler()).demonstracao).toBe(true);
    expect(argumentos(demo.repo.rastro)[2]).toMatchObject({ comSimulados: true });
  });
});
