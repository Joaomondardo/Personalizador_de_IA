import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { LerNumerosUseCase } from '../application/use-cases/ler-numeros.use-case';
import type { NumerosRepositorio } from '../application/ports/numeros-repositorio.port';
import type { PedidoNumeros } from '../domain/leitura';

const AGORA = new Date('2026-12-21T17:30:00Z'); // 14:30 em São Paulo
const ha = (minutos: number) => new Date(AGORA.getTime() - minutos * 60_000);
const ctx = ContextoAcesso.doJob('t1', 'x');
const ANA = 'u-ana';
const foto = (o = {}) => ({ equipeId: 'e1', atendenteId: '', canalId: 'c1', abertos: 1, esperando: 1, parados: 0, naoLidas: 0, ...o });
const linha = (o = {}) => ({
  equipeId: 'e1', atendenteId: '', canalId: 'c1', origem: 'Contato', tipo: 'INDIVIDUAL', recebidos: 1, concluidos: 1, concluidosSoRobo: 0,
  somaTempoAtendimentoS: 600, qtdTempoAtendimento: 1, somaPrimeiraRespostaS: 0, qtdPrimeiraResposta: 0, ...o,
});
const ULTIMA = { situacao: 'ok' as const, fotoEm: ha(5), recentesEm: ha(5), recentesContinuaDe: null, releituraContinuaDe: null, releituraConcluidaEm: '2026-12-21' };
const PERIODO = { nome: 'ultimos_7_dias', inicio: '2026-12-14', fim: '2026-12-20', emAndamento: false };

function montar(o: { ultima?: object | null; config?: unknown; foto?: object[]; linhas?: object[]; anterior?: object[]; primeiro?: string | null; semNomes?: boolean } = {}) {
  const repo = {
    lerConfiguracao: vi.fn(async () => o.config ?? null),
    ultimaColeta: vi.fn(async () => (o.ultima === null ? null : { ...ULTIMA, ...o.ultima })),
    foto: vi.fn(async () => o.foto ?? [foto()]),
    periodo: vi.fn(async (_c: unknown, de: string) => (de === PERIODO.inicio ? (o.linhas ?? [linha()]) : (o.anterior ?? []))),
    primeiroDia: vi.fn(async () => (o.primeiro === undefined ? '2026-11-01' : o.primeiro)),
  };
  const nomes = { equipes: [{ id: 'e1', nome: 'Comercial' }, { id: 'E2', nome: 'Suporte' }], atendentes: [{ id: ANA, nome: 'Ana' }, { id: 'u-bia', nome: 'Bia' }], canais: [{ id: 'c1', nome: 'WhatsApp' }] };
  const canais = {
    listarCatalogo: vi.fn(async () => { if (o.semNomes) throw new Error('503'); return { itens: nomes.equipes }; }),
    obterCredenciais: vi.fn(async () => ({})),
    obter: () => ({ atendimentos: { nomes: vi.fn(async (_c: unknown, r: 'atendentes' | 'canais') => (o.semNomes ? { sucesso: false, itens: [] } : { sucesso: true, itens: nomes[r] })) } }),
  };
  const uc = new LerNumerosUseCase(repo as unknown as NumerosRepositorio, canais as never);
  return { repo, canais, ler: (p: Partial<PedidoNumeros> = {}) => uc.executar(ctx, { periodo: PERIODO, anterior: null, equipes: undefined, porAtendente: false, agora: AGORA, ...p } as PedidoNumeros) };
}
const ok = async (p: Promise<unknown>) => (await p) as any;

describe('sem dado, dado velho e conexão', () => {
  it('nunca houve leitura que terminasse: sem_coleta, com o texto e sem número', async () => {
    for (const ultima of [null, { situacao: 'falhou', fotoEm: null, recentesEm: null }]) {
      const m = montar({ ultima });
      expect(await m.ler()).toEqual({ situacao: 'sem_coleta', avisos: ['Ainda não tenho os números do atendimento. A primeira leitura acontece em até 15 minutos depois de a habilidade ser ligada.'] });
      expect(m.repo.foto).not.toHaveBeenCalled();
    }
  });
  it('o texto de "sem coleta" segue o intervalo da Upp e diz quando a conexão foi recusada', async () => {
    const r = await ok(montar({ ultima: { situacao: 'token_invalido', fotoEm: null, recentesEm: null }, config: { intervaloColetaMinutos: 30 } }).ler());
    expect(r.avisos).toEqual([expect.stringContaining('até 30 minutos'), 'A conexão com o Uppchannel precisa ser revista pela empresa.']);
  });
  it('dado fresco: sem aviso; cada parte diz de quando é', async () => {
    const r = await ok(montar().ler());
    expect(r).toMatchObject({ situacao: 'ok', fuso: 'America/Sao_Paulo', avisos: [], agora: { coletado_em: ha(5).toISOString() }, periodo: { coletado_em: ha(5).toISOString() } });
    expect(r).not.toHaveProperty('desatualizado');
  });
  it('mais velho do que o limite da Upp: desatualizado, com a hora da empresa; token inválido soma o aviso da conexão', async () => {
    const r = await ok(montar({ ultima: { situacao: 'token_invalido', fotoEm: ha(120), recentesEm: ha(120) } }).ler());
    expect(r).toMatchObject({ situacao: 'ok', desatualizado: true, agora: { total: { abertos: 1 } } });
    expect(r.avisos).toEqual(['Estes números são de 21/12/2026 às 12:30 e podem estar desatualizados.', 'A conexão com o Uppchannel precisa ser revista pela empresa.']);
    expect(await ok(montar({ ultima: { fotoEm: ha(46), recentesEm: ha(46) }, config: { desatualizadoMinutos: 60 } }).ler())).not.toHaveProperty('desatualizado');
  });
  it('foto que nunca terminou não vira zero', async () => {
    const r = await ok(montar({ ultima: { situacao: 'parcial', fotoEm: null }, foto: [] }).ler());
    expect(r.agora).toBeNull();
    expect(r.avisos).toEqual(['Ainda não terminei de ler os atendimentos abertos, então não sei como está agora.']);
  });
  it('período anterior ao que está guardado: diz a data; tudo antes dela: sem número', async () => {
    const parte = await ok(montar({ primeiro: '2026-12-16' }).ler());
    expect(parte.periodo).toMatchObject({ dados_desde: '2026-12-16', total: { recebidos: 1 } });
    expect(parte.avisos).toEqual(['Tenho números a partir de 16/12/2026.']);
    const nada = await ok(montar({ primeiro: '2026-12-21', linhas: [] }).ler());
    expect(nada.periodo.total).toBeNull();
    expect((await ok(montar({ primeiro: null, linhas: [] }).ler())).periodo.total).toMatchObject({ recebidos: 0, tempo_medio_atendimento_s: null });
  });
  it('leitura longa ainda em andamento: avisa até onde faltam dados', async () => {
    const r = await ok(montar({ ultima: { situacao: 'parcial', releituraConcluidaEm: null, releituraContinuaDe: '2026-12-05' } }).ler({ periodo: { nome: 'personalizado', inicio: '2026-12-01', fim: '2026-12-20', emAndamento: false } }));
    expect(r.avisos).toEqual(['Ainda estou lendo os atendimentos de 05/12/2026 a 13/12/2026: os números desses dias podem estar incompletos.']);
  });
});

describe('contas', () => {
  it('médias pela soma e pela quantidade, com quantos foram medidos; nada medido é nulo, nunca zero', async () => {
    const linhas = [linha({ recebidos: 3, somaTempoAtendimentoS: 1000, qtdTempoAtendimento: 2, somaPrimeiraRespostaS: 90, qtdPrimeiraResposta: 1 }), linha({ equipeId: 'E2', somaTempoAtendimentoS: 200, qtdTempoAtendimento: 1, concluidosSoRobo: 1 })];
    const { periodo } = await ok(montar({ linhas }).ler());
    expect(periodo.total).toEqual({ recebidos: 4, concluidos: 2, concluidos_so_robo: 1, tempo_medio_atendimento_s: 400, medidos_tempo_atendimento: 3, tempo_medio_primeira_resposta_s: 90, medidos_primeira_resposta: 1 });
    expect(periodo.por_equipe.find((e: any) => e.nome === 'Suporte')).toMatchObject({ tempo_medio_primeira_resposta_s: null, medidos_primeira_resposta: 0 });
  });
  it('por equipe e canal; quem saiu da lista do Uppchannel aparece junto como não listado; sem equipe tem linha própria', async () => {
    const r = await ok(montar({ linhas: [linha(), linha({ equipeId: 'velha-1' }), linha({ equipeId: 'velha-2' }), linha({ equipeId: '', canalId: 'sumiu' })] }).ler());
    expect(r.periodo.por_equipe.map((e: any) => [e.nome, e.recebidos])).toEqual([['equipe não listada', 2], ['Comercial', 1], ['sem equipe', 1]]);
    expect(r.periodo.por_canal.map((e: any) => e.nome)).toEqual(['WhatsApp', 'canal não listado']);
  });
  it('origem só aparece quando há mais de uma', async () => {
    expect((await ok(montar().ler())).periodo).not.toHaveProperty('por_origem');
    const r = await ok(montar({ linhas: [linha(), linha({ origem: 'Empresa' }), linha({ origem: 'outros' })] }).ler());
    expect(r.periodo.por_origem.map((e: any) => e.nome)).toEqual(['Contato', 'Empresa', 'outros']);
  });
  it('comparação: os dois períodos, e o aviso quando o atual ainda não terminou', async () => {
    const anterior = { ...PERIODO, inicio: '2026-12-07', fim: '2026-12-13' };
    const r = await ok(montar({ anterior: [linha({ recebidos: 9 })] }).ler({ anterior }));
    expect(r.periodo_anterior).toMatchObject({ inicio: '2026-12-07', total: { recebidos: 9 } });
    expect(r.avisos).toEqual([]);
    const aberto = await ok(montar().ler({ anterior, periodo: { ...PERIODO, emAndamento: true } }));
    expect(aberto.avisos).toEqual(['O período atual ainda não terminou e o anterior está com os dias inteiros: uma queda pode ser só o tempo que falta.']);
  });
  it('o que o Uppchannel não entrega vem listado, com a resposta pronta', async () => {
    const { indisponiveis } = await ok(montar().ler());
    expect(indisponiveis).toEqual({
      indicadores: ['tempo de espera', 'nota de satisfação (CSAT)', 'janela perto de fechar', 'transferências entre pessoas', 'reaberturas', 'abandonos'],
      resposta: 'O Uppchannel não entrega {indicador}, então não consigo informar.',
    });
  });
});

describe('respostas do cliente', () => {
  it('por atendente só com "Sim", em ordem alfabética (sem ranking)', async () => {
    const linhas = [linha({ atendenteId: 'u-bia', recebidos: 9 }), linha({ atendenteId: ANA }), linha({ atendenteId: 'saiu' }), linha()];
    const nao = await ok(montar({ linhas, foto: [foto({ atendenteId: ANA })] }).ler());
    expect(JSON.stringify(nao)).not.toMatch(/Ana|Bia|por_atendente/);
    const sim = await ok(montar({ linhas }).ler({ porAtendente: true }));
    expect(sim.periodo.por_atendente.map((e: any) => e.nome)).toEqual(['Ana', 'Bia', 'atendente não listado', 'sem atendente']);
  });
  it('equipes acompanhadas por nome (sem acento nem maiúscula) ou por id: o resto não entra em nenhum número', async () => {
    const dados = { linhas: [linha(), linha({ equipeId: 'E2', recebidos: 5 }), linha({ equipeId: '' })], foto: [foto(), foto({ equipeId: 'E2', abertos: 7 })] };
    for (const equipes of ['suporte', ['E2'], 'SUPORTE, Inexistente']) {
      const r = await ok(montar(dados).ler({ equipes }));
      expect(r.periodo.total.recebidos).toBe(5);
      expect(r.agora.total.abertos).toBe(7);
      expect(r.equipes_nao_encontradas).toEqual(String(equipes).includes('Inex') ? ['Inexistente'] : undefined);
    }
    for (const equipes of ['', null, 'todas', 'Todas as equipes']) expect((await ok(montar(dados).ler({ equipes }))).periodo.total.recebidos).toBe(7);
    const nenhuma = await ok(montar(dados).ler({ equipes: 'Nenhuma destas' }));
    expect([nenhuma.periodo.total, nenhuma.agora.total, nenhuma.equipes_nao_encontradas]).toEqual([null, null, ['Nenhuma destas']]);
  });
  it('sem a lista de nomes: os números vêm, com "não listada"; mas se há equipes escolhidas por nome, não mostra o que não pode conferir', async () => {
    const r = await ok(montar({ semNomes: true }).ler());
    expect(r.periodo.por_equipe[0].nome).toBe('equipe não listada');
    expect(r.avisos).toEqual(['Não consegui ler agora os nomes das equipes, dos atendentes ou dos canais.']);
    await expect(montar({ semNomes: true }).ler({ equipes: 'Suporte' })).rejects.toThrow('EQUIPES_NAO_CONFERIDAS');
    expect((await ok(montar({ semNomes: true }).ler({ equipes: ['e1'] }))).periodo.total.recebidos).toBe(1);
  });
});
