import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ErroAplicacao } from '../../../compartilhado/domain/erros';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { Canal, CanaisApi, ItemCatalogo, PainelCanal, RecursoCatalogo, ResultadoAcaoCanal, ResultadoCriarCardCanal } from '../../canais/application/api/canais.api';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import type { AcaoGateway, DadosLista, DadosPainel, PedidoAcao, RegistroAcao } from '../domain/acao';
import { agenteId, ctxSistema, pedido as pedidoBase, snapshotBase, snapshotId, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

/** Catálogo "do canal": três equipes (uma com acento), duas etiquetas e um painel. O gateway não confere se o id existe: só o formato. */
const CATALOGO: Record<RecursoCatalogo, ItemCatalogo[]> = {
  equipes: [
    { id: 'eq-1', nome: 'Comercial' },
    { id: 'eq-2', nome: 'Suporte Técnico' },
    { id: 'eq-3', nome: 'Atenção Premium' },
  ],
  atendentes: [{ id: 'u-1', nome: 'Maria Souza' }],
  etiquetas: [
    { id: 'tag-1', nome: 'VIP' },
    { id: 'tag-2', nome: 'Retornar' },
  ],
  paineis: [{ id: 'p-1', nome: 'Vendas' }],
};
const PAINEL: PainelCanal = {
  id: 'p-1',
  nome: 'Vendas',
  etapas: [
    { id: 'et-1', nome: 'Novo' },
    { id: 'et-2', nome: 'Proposta' },
  ],
  motivosPerda: [{ id: 'mot-1', nome: 'Preço' }],
};
const HABILIDADES = ['transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];

function montar(opcoes: { config?: Record<string, Record<string, unknown>>; habilidades?: string[]; catalogo?: Partial<Record<RecursoCatalogo, ItemCatalogo[]>>; canalFalha?: boolean; demo?: boolean } = {}) {
  const registros: NovoRegistroAcao[] = [];
  const ok = async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'ok' });
  const transferir = vi.fn(ok);
  const concluir = vi.fn(ok);
  const atualizarContato = vi.fn(ok);
  const criarCard = vi.fn(async (): Promise<ResultadoCriarCardCanal> => ({ sucesso: true, detalhe: 'ok', cardId: 'card-1' }));
  const moverCard = vi.fn(ok);
  const anotarCard = vi.fn(ok);
  const marcarResultadoCard = vi.fn(ok);
  const canal = {
    tipo: opcoes.demo ? 'simulado' : CANAL_UPPCHANNEL,
    saida: { enviarMensagem: vi.fn(async () => ({ sucesso: true, detalhe: 'ok' })) },
    acoes: { transferir, concluir, atualizarContato, criarCard, moverCard, anotarCard, marcarResultadoCard, consultarContato: vi.fn() },
  };
  const listarCatalogo = vi.fn(async (_c: unknown, recurso: RecursoCatalogo) => {
    if (opcoes.canalFalha) throw new ErroAplicacao('EQUIPES_INDISPONIVEIS', 'indisponível', 503);
    return { itens: opcoes.catalogo?.[recurso] ?? CATALOGO[recurso] };
  });
  const obterPainelCrm = vi.fn(async (_c: unknown, _id: string) => PAINEL);
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
    listarCatalogo,
    obterPainelCrm,
  };
  const snapshot: SnapshotAcao = snapshotBase({ habilidades: opcoes.habilidades ?? HABILIDADES, configAcoes: opcoes.config ?? {}, assinatura: null });
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  consultaTeste.registrar({ obter: async () => ({ ...snapshot, modo: 'teste' }) });
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const uc = new ExecutarAcaoUseCase(
    { obterSnapshotParaAcao: vi.fn(async () => snapshot) } as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    { telefoneDoContatoEmAtendimento: vi.fn(async () => '+5548999990000'), contatoIdEmAtendimento: vi.fn(async () => 'contato-1') } as unknown as AtendimentoApi,
    auditoria as unknown as AuditoriaApi,
    {
      inserir: async (_c, r) => (registros.push(r), true),
      buscarPorChave: async (_c, k) => {
        const r = registros.find((x) => x.tenantId === k.tenantId && x.snapshotId === k.snapshotId && x.conversaId === k.conversaId && x.acao === k.acao && x.requestId === k.requestId);
        return r ? ({ ...r, id: 'x', criadoEm: new Date() } as RegistroAcao) : null;
      },
      listarPorRequestId: async (_c, tid, rid) => registros.filter((x) => x.tenantId === tid && x.requestId === rid).map((r) => ({ ...r, id: 'x', criadoEm: new Date() }) as RegistroAcao),
      listar: async () => ({ itens: [], proximoCursor: null }),
    },
    { MODO_DEMONSTRACAO: opcoes.demo ?? false } as Ambiente,
    consultaTeste,
    new EstrategiaAcaoFactory(),
    new TravaMemoria(),
    vinculosEmMemoria(),
  );
  return { uc, registros, transferir, concluir, atualizarContato, criarCard, moverCard, anotarCard, marcarResultadoCard, listarCatalogo, obterPainelCrm, auditoria };
}

type M = ReturnType<typeof montar>;
const roda = (m: M, acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) => m.uc.executar(ctxSistema, pedidoBase({ acao, parametros, ...extra }));
const itens = (r: { dados: unknown }) => (r.dados as DadosLista).itens;

const LIMITE_EQUIPE = { transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] } };
const LIMITE_ATENDENTE = { transferir_para_atendente: { destinos: [{ chave: 'maria', id: 'u-1', nome: 'Maria' }] } };
const ETAPAS = [{ chave: 'novo', id: 'et-1', nome: 'Novo' }];

describe('transferir: uma habilidade por tipo de destino, no gateway uma ação só (transferir_atendimento)', () => {
  it('só equipe: tipo equipe passa, tipo atendente é recusado de vez (habilidade não liberada) e fica registrado', async () => {
    const m = montar({ habilidades: ['transferir_para_equipe'] });
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-2', despedida: 'Até já' })).sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'equipe', id: 'eq-2' });
    const outro = montar({ habilidades: ['transferir_para_equipe'] });
    const r = await roda(outro, 'transferir_atendimento', { tipo: 'atendente', id: 'u-1' });
    expect(r).toMatchObject({ sucesso: false });
    expect(r.repetivel).toBeUndefined();
    expect(r.detalhe).toMatch(/não está liberada/);
    expect(outro.transferir).not.toHaveBeenCalled();
    expect(outro.registros).toHaveLength(1);
  });

  it('só atendente é o espelho; sem nenhuma das duas, a ação não está liberada', async () => {
    const m = montar({ habilidades: ['transferir_para_atendente'] });
    expect((await roda(m, 'transferir_atendimento', { tipo: 'atendente', id: 'u-1' })).sucesso).toBe(true);
    expect((await roda(montar({ habilidades: ['transferir_para_atendente'] }), 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' })).detalhe).toMatch(/não está liberada/);
    expect((await roda(montar({ habilidades: ['concluir_atendimento'] }), 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' })).detalhe).toMatch(/não está liberada/);
  });

  it('com limite de cada habilidade: só o id da lista dela; a auditoria leva a chave do destino e nunca o id', async () => {
    const m = montar({ config: { ...LIMITE_EQUIPE, ...LIMITE_ATENDENTE } });
    expect(await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-9' })).toMatchObject({ sucesso: false, repetivel: true });
    // O id de um atendente não vale na lista de equipes (cada habilidade tem a sua).
    expect(await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'u-1' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.transferir).not.toHaveBeenCalled();
    expect(m.registros).toHaveLength(0);
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' });
    expect(r.sucesso).toBe(true);
    expect(r.detalhe).toMatch(/comercial/);
    expect(r.detalhe).not.toMatch(/eq-1/);
    const evento = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { mudancas: Record<string, unknown> }]>)[0]![1];
    expect(evento.mudancas.destinoChave).toBe('comercial');
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toContain('eq-1');
  });

  it('destino com campo fora do formato (`tipo`, `quandoUsar`) invalida a configuração: recusa definitiva, sem chamar o canal', async () => {
    for (const extra of [{ tipo: 'equipe' }, { quandoUsar: 'x' }]) {
      const m = montar({ config: { transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial', ...extra }] } } });
      const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' });
      expect(r, JSON.stringify(extra)).toMatchObject({ sucesso: false });
      expect(r.repetivel, JSON.stringify(extra)).toBeUndefined();
      expect(m.transferir).not.toHaveBeenCalled();
    }
  });

  it('parâmetros: tipo e id obrigatórios e seguros; parâmetro por chave (`destino`) não existe; a recusa não gasta a tentativa', async () => {
    const m = montar();
    const requestId = 'req-1';
    for (const p of <Array<Record<string, string>>>[{ id: 'eq-1' }, { tipo: 'robo', id: 'eq-1' }, { tipo: 'equipe' }, { tipo: 'equipe', id: '../x' }, { destino: 'comercial' }, { tipo: 'equipe', destino: 'comercial' }]) {
      expect(await roda(m, 'transferir_atendimento', p, { requestId }), JSON.stringify(p)).toMatchObject({ sucesso: false, repetivel: true });
    }
    expect(m.transferir).not.toHaveBeenCalled();
    expect(m.registros).toHaveLength(0);
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' }, { requestId })).sucesso).toBe(true);
    // Um encerramento por execução: depois dele, concluir é recusado.
    expect((await roda(m, 'concluir_atendimento', {}, { requestId })).sucesso).toBe(false);
    expect(m.registros).toHaveLength(2);
  });

  it('configuração fora do formato: recusa definitiva (registrada)', async () => {
    const m = montar({ config: { transferir_para_equipe: { destinos: 'x' } } });
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' });
    expect(r.sucesso).toBe(false);
    expect(r.repetivel).toBeUndefined();
  });
});

describe('CRM: uma habilidade por ação', () => {
  it('criar não libera mover, anotar nem resultado; cada uma só existe com a sua habilidade', async () => {
    const m = montar({ habilidades: ['criar_card_crm'] });
    expect((await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-1', etapa_id: 'et-1' })).sucesso).toBe(true);
    for (const [acao, p] of [['alterar_card_crm', { etapa_id: 'et-2' }], ['anotar_card', { texto: 'x' }], ['marcar_resultado_card', { resultado: 'ganho' }]] as const) {
      const r = await roda(m, acao, p);
      expect(r.sucesso, acao).toBe(false);
      expect(r.detalhe, acao).toMatch(/não está liberada/);
    }
    expect(m.moverCard).not.toHaveBeenCalled();
    expect(m.anotarCard).not.toHaveBeenCalled();
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    // Sem criar, as outras três funcionam por si (e exigem o card criado por este agente na conversa).
    const sem = montar({ habilidades: ['alterar_card_crm', 'anotar_card', 'marcar_resultado_card'] });
    expect((await roda(sem, 'criar_card_crm', { titulo: 'x', painel_id: 'p-1', etapa_id: 'et-1' })).detalhe).toMatch(/não está liberada/);
    for (const [acao, p] of [['alterar_card_crm', { etapa_id: 'et-2' }], ['anotar_card', { texto: 'x' }], ['marcar_resultado_card', { resultado: 'ganho' }]] as const) {
      expect(await roda(sem, acao, p), acao).toMatchObject({ sucesso: false, repetivel: true });
      expect((await roda(sem, acao, p)).detalhe, acao).toMatch(/^CARD_INEXISTENTE/);
    }
  });

  it('criar sem limite: painel e etapa por id; sem eles é recusa corrigível; o card vira vínculo e as demais agem sobre ele', async () => {
    const m = montar();
    expect(await roda(m, 'criar_card_crm', { titulo: 'a' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.criarCard).not.toHaveBeenCalled();
    expect((await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-1', etapa_id: 'et-2' })).sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ etapaId: 'et-2' }));
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-1' })).sucesso).toBe(true);
    expect(m.moverCard).toHaveBeenCalledWith(expect.anything(), 'card-1', 'et-1');
    expect((await roda(m, 'anotar_card', { texto: 'Cliente quer proposta' })).sucesso).toBe(true);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-1' })).sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenCalledWith(expect.anything(), 'card-1', 'perdido', 'mot-1');
  });

  it('criar com limite exige painel E etapa da lista; só o painel, sem etapas, NÃO é limite; campo fora do formato invalida a configuração', async () => {
    const l = montar({ config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: ETAPAS } } });
    expect(await roda(l, 'criar_card_crm', { titulo: 'a', painel_id: 'p-2', etapa_id: 'et-1' })).toMatchObject({ repetivel: true });
    expect(await roda(l, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-9' })).toMatchObject({ repetivel: true });
    // Sem etapa informada o card NÃO cai na primeira da lista.
    expect(await roda(l, 'criar_card_crm', { titulo: 'a' })).toMatchObject({ repetivel: true });
    expect(l.criarCard).not.toHaveBeenCalled();
    // Sem informar o painel, vale o da configuração.
    expect((await roda(l, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' })).sucesso).toBe(true);
    expect(l.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ etapaId: 'et-1' }));
    const soPainel = montar({ config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' } } } });
    expect((await roda(soPainel, 'criar_card_crm', { titulo: 'a', painel_id: 'p-7', etapa_id: 'et-7' })).sucesso).toBe(true);
    // Campo que não é do formato (`permitirMover`) invalida a configuração de criar: recusa definitiva, e nada é criado.
    const fora = montar({ config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: ETAPAS, permitirMover: false } } });
    const r = await roda(fora, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r).toMatchObject({ sucesso: false });
    expect(r.repetivel).toBeUndefined();
    expect(fora.criarCard).not.toHaveBeenCalled();
  });

  it('mover com limite: só as etapas da lista; sem limite, qualquer etapa; id inseguro é recusa corrigível', async () => {
    const m = montar({ config: { alterar_card_crm: { etapas: ETAPAS } } });
    await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    expect(await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(await roda(m, 'alterar_card_crm', { etapa_id: '../x' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(await roda(m, 'alterar_card_crm', { etapa: 'novo' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.moverCard).not.toHaveBeenCalled();
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-1' })).sucesso).toBe(true);
  });

  it('resultado: ganho e perdido valem os dois; perdido exige motivo_id e, com limite, um da lista', async () => {
    const m = montar({ config: { marcar_resultado_card: { motivos: [{ chave: 'preco', id: 'mot-1', nome: 'Preço' }] } } });
    await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    expect(await roda(m, 'marcar_resultado_card', { resultado: 'quem sabe' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(await roda(m, 'marcar_resultado_card', { resultado: 'perdido' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-9' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    const r = await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-1' });
    expect(r.sucesso).toBe(true);
    expect(r.detalhe).toMatch(/preco/);
    const g = montar();
    await roda(g, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    expect((await roda(g, 'marcar_resultado_card', { resultado: 'ganho' })).sucesso).toBe(true);
  });

  it('resultado restrito (restaurado em 18/12): só ganho recusa perdido, só perdido recusa ganho, sem chamar o canal nem gastar a tentativa', async () => {
    const soGanho = montar({ config: { marcar_resultado_card: { permitirPerdido: false } } });
    await roda(soGanho, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    const recusa = await roda(soGanho, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-1' });
    expect(recusa).toMatchObject({ sucesso: false, repetivel: true });
    expect(recusa.detalhe).toMatch(/Resultado não liberado\. Resultados válidos: ganho\./);
    expect(soGanho.marcarResultadoCard).not.toHaveBeenCalled();
    expect((await roda(soGanho, 'marcar_resultado_card', { resultado: 'ganho' })).sucesso).toBe(true);

    const soPerdido = montar({ config: { marcar_resultado_card: { permitirGanho: false, permitirPerdido: true } } });
    await roda(soPerdido, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    const r2 = await roda(soPerdido, 'marcar_resultado_card', { resultado: 'ganho' });
    expect(r2).toMatchObject({ sucesso: false, repetivel: true });
    expect(r2.detalhe).toMatch(/Resultado não liberado\. Resultados válidos: perdido\./);
    expect(soPerdido.marcarResultadoCard).not.toHaveBeenCalled();
    expect((await roda(soPerdido, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-1' })).sucesso).toBe(true);

    // Fora das opções continua com a mensagem própria e a lista do que está liberado.
    const fora = await roda(montar({ config: { marcar_resultado_card: { permitirPerdido: false } } }), 'marcar_resultado_card', { resultado: 'quem sabe' });
    expect(fora.detalhe).toMatch(/Resultados válidos: ganho\./);
  });

  it('resultado com os dois liberadores false: configuração inválida, recusa definitiva', async () => {
    const m = montar({ config: { marcar_resultado_card: { permitirGanho: false, permitirPerdido: false } } });
    await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    const r = await roda(m, 'marcar_resultado_card', { resultado: 'ganho' });
    expect(r.sucesso).toBe(false);
    expect(r.repetivel).toBeFalsy();
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
  });

  it('anotar: texto obrigatório e até 1000 caracteres; sem card criado por este agente, CARD_INEXISTENTE e a tentativa não é gasta', async () => {
    const m = montar();
    const r = await roda(m, 'anotar_card', { texto: 'x' });
    expect(r).toMatchObject({ sucesso: false, repetivel: true });
    expect(r.detalhe).toMatch(/^CARD_INEXISTENTE/);
    await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' });
    expect(await roda(m, 'anotar_card', { texto: 'x'.repeat(1001) })).toMatchObject({ sucesso: false, repetivel: true });
    expect((await roda(m, 'anotar_card', { texto: 'ok' })).sucesso).toBe(true);
  });

  it('modo teste simula tudo, com o vínculo fictício', async () => {
    const m = montar();
    const base = { modo: 'teste' as const };
    expect(await roda(m, 'anotar_card', { texto: 'x' }, base)).toMatchObject({ sucesso: false, repetivel: true });
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' }, base)).simulada).toBe(true);
    expect((await roda(m, 'anotar_card', { texto: 'x' }, base)).sucesso).toBe(true);
    expect(m.criarCard).not.toHaveBeenCalled();
    expect(m.anotarCard).not.toHaveBeenCalled();
  });
});

describe('consultas no formato por habilidade', () => {
  it('listar_equipes e listar_atendentes seguem a habilidade do tipo; o limite de cada uma devolve só os dela', async () => {
    const m = montar({ habilidades: ['transferir_para_equipe'] });
    expect((await roda(m, 'listar_equipes')).sucesso).toBe(true);
    expect((await roda(m, 'listar_atendentes')).detalhe).toMatch(/não está liberada/);
    const l = montar({ config: { ...LIMITE_EQUIPE, ...LIMITE_ATENDENTE } });
    expect(itens(await roda(l, 'listar_equipes'))).toEqual([{ id: 'eq-1', nome: 'Comercial' }]);
    expect(itens(await roda(l, 'listar_atendentes'))).toEqual([{ id: 'u-1', nome: 'Maria' }]);
    expect(l.listarCatalogo).not.toHaveBeenCalled();
  });

  it('as consultas do CRM existem com criar, mover ou resultado; só anotar não as tem', async () => {
    for (const h of ['criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card']) {
      const m = montar({ habilidades: [h] });
      expect((await roda(m, 'listar_paineis_crm')).sucesso, h).toBe(true);
      expect((await roda(m, 'consultar_painel_crm', { painel_id: 'p-1' })).sucesso, h).toBe(true);
    }
    const so = montar({ habilidades: ['anotar_card'] });
    expect((await roda(so, 'listar_paineis_crm')).detalhe).toMatch(/não está liberada/);
    expect((await roda(so, 'consultar_painel_crm', { painel_id: 'p-1' })).detalhe).toMatch(/não está liberada/);
  });

  it('consultar_painel_crm: etapas = união dos limites de criar e mover; sem limite em uma delas, sem limite; motivos só com resultado ligado', async () => {
    const etapas = (r: { dados: unknown }) => (r.dados as DadosPainel).etapas.itens.map((i) => i.id);
    const motivos = (r: { dados: unknown }) => (r.dados as DadosPainel).motivos_perda.itens.map((i) => i.id);
    const dois = montar({
      habilidades: ['criar_card_crm', 'alterar_card_crm'],
      config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: ETAPAS }, alterar_card_crm: { etapas: [{ chave: 'proposta', id: 'et-2', nome: 'Proposta' }] } },
    });
    const r2 = await roda(dois, 'consultar_painel_crm', { painel_id: 'p-1' });
    expect(etapas(r2)).toEqual(['et-1', 'et-2']);
    // Resultado desligado: nenhum motivo é usável.
    expect(motivos(r2)).toEqual([]);
    // Tudo limitado pela configuração: o canal nem é chamado.
    expect(dois.obterPainelCrm).not.toHaveBeenCalled();
    expect(await roda(dois, 'consultar_painel_crm', { painel_id: 'p-2' })).toMatchObject({ sucesso: false, repetivel: true });

    const livre = montar({ habilidades: ['criar_card_crm', 'alterar_card_crm', 'marcar_resultado_card'], config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: ETAPAS } } });
    const rl = await roda(livre, 'consultar_painel_crm', { painel_id: 'p-1' });
    expect(etapas(rl)).toEqual(['et-1', 'et-2']);
    expect(motivos(rl)).toEqual(['mot-1']);

    const limitado = montar({ habilidades: ['marcar_resultado_card'], config: { marcar_resultado_card: { motivos: [{ chave: 'preco', id: 'mot-1', nome: 'Preço' }] } } });
    expect(motivos(await roda(limitado, 'consultar_painel_crm', { painel_id: 'p-1' }))).toEqual(['mot-1']);
    // Só ganho liberado: nenhum motivo de perda é usável, como no antigo.
    const soGanho = montar({ habilidades: ['marcar_resultado_card'], config: { marcar_resultado_card: { permitirPerdido: false, motivos: [{ chave: 'preco', id: 'mot-1', nome: 'Preço' }] } } });
    expect(motivos(await roda(soGanho, 'consultar_painel_crm', { painel_id: 'p-1' }))).toEqual([]);
    expect(itens(await roda(montar({ habilidades: ['criar_card_crm'], config: { criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: ETAPAS } } }), 'listar_paineis_crm'))).toEqual([{ id: 'p-1', nome: 'Vendas' }]);
  });

  it('configuração de CRM fora do formato: consulta recusada de vez', async () => {
    const m = montar({ habilidades: ['alterar_card_crm'], config: { alterar_card_crm: { etapas: 'x' } } });
    expect(await roda(m, 'listar_paineis_crm')).toMatchObject({ sucesso: false });
    expect((await roda(m, 'listar_paineis_crm')).repetivel).toBeUndefined();
  });
});

describe('o que cada chave de habilidade libera', () => {
  it('criar_card_crm sozinha libera só criar: anotar, mover e marcar resultado não estão liberadas', async () => {
    const m = montar({ habilidades: ['criar_card_crm'] });
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' })).sucesso).toBe(true);
    expect((await roda(m, 'anotar_card', { texto: 'x' })).detalhe).toMatch(/não está liberada/);
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' })).detalhe).toMatch(/não está liberada/);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'ganho' })).detalhe).toMatch(/não está liberada/);
    expect(m.anotarCard).not.toHaveBeenCalled();
    expect(m.moverCard).not.toHaveBeenCalled();
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
  });

  it('a chave transferir_atendimento não é habilidade: não libera a transferência nem as listas', async () => {
    const t = montar({ habilidades: ['transferir_atendimento'] });
    expect((await roda(t, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-2' })).detalhe).toMatch(/não está liberada/);
    expect((await roda(t, 'listar_equipes')).sucesso).toBe(false);
    expect((await roda(t, 'listar_atendentes')).sucesso).toBe(false);
    expect(t.transferir).not.toHaveBeenCalled();
  });
});
