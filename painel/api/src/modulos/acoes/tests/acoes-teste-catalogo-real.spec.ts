import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { CanaisApi } from '../../canais/application/api/canais.api';
import { ListarCatalogoCanalUseCase } from '../../canais/application/use-cases/listar-catalogo-canal.use-case';
import type { ObterCredenciaisCanalUseCase } from '../../canais/application/use-cases/obter-credenciais-canal.use-case';
import type { CredenciaisCanal } from '../../canais/domain/canal';
import { CATALOGO_SIMULADO } from '../../canais/infrastructure/adapters/simulado/canal-simulado';
import { CanalUppchannel } from '../../canais/infrastructure/adapters/uppchannel/canal-uppchannel';
import { ClienteUppchannel } from '../../canais/infrastructure/adapters/uppchannel/cliente-uppchannel';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { AcaoGateway, DadosLista, DadosPainel, PedidoAcao, RegistroAcao } from '../domain/acao';
import { ctxSistema, pedido as pedidoBase, snapshotBase, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

/** Nomes que só existem na conta "real" deste teste: nenhum deles aparece na lista fictícia do canal simulado. */
const REAL = {
  '/core/v2/department': [{ id: 'dep-9', name: 'Equipe Zeta Real' }],
  '/core/v1/agent': [{ id: 'ag-9', name: 'Atendente Omega Real' }],
  '/core/v1/tag': [{ id: 'tag-9', name: 'Etiqueta Sigma Real' }],
} as Record<string, unknown>;

function montar(opcoes: { token?: string | null; fetchFalha?: boolean } = {}) {
  const chamadas: Array<{ metodo: string; url: string }> = [];
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    const caminho = new URL(url).pathname;
    chamadas.push({ metodo: init.method ?? 'GET', url: caminho });
    if (opcoes.fetchFalha) return new Response('{}', { status: 500 });
    if (caminho === '/crm/v1/panel/p-9') return new Response(JSON.stringify({ id: 'p-9', name: 'Painel Real', steps: [{ id: 'et-9', name: 'Etapa Real' }] }), { status: 200 });
    if (caminho === '/crm/v1/panel/p-9/lost-reason') return new Response(JSON.stringify([{ id: 'mot-9', name: 'Motivo Real' }]), { status: 200 });
    return new Response(JSON.stringify(REAL[caminho] ?? { itens: 'x' }), { status: 200 });
  });
  const canal = new CanalUppchannel(new ClienteUppchannel(async () => undefined, fetchFn as unknown as typeof fetch, 50));
  const token = opcoes.token === undefined ? 'tok' : opcoes.token;
  const cred: CredenciaisCanal = { tenantId, uppchannelToken: token, uppchannelApiUrl: 'https://uppchannel.exemplo.test' };
  const catalogo = new ListarCatalogoCanalUseCase({ obter: () => canal } as never, { executar: async () => cred } as unknown as ObterCredenciaisCanalUseCase);
  const canais = {
    obter: () => canal,
    obterCredenciais: async () => cred,
    listarCatalogo: (c: never, r: never) => catalogo.executar(c, r),
    obterPainelCrm: (c: never, id: string) => catalogo.obterPainel(c, id),
  };
  const registros: NovoRegistroAcao[] = [];
  const snapshot: SnapshotAcao = snapshotBase({
    habilidades: ['transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'],
    configAcoes: {},
    assinatura: null,
  });
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  consultaTeste.registrar({ obter: async () => ({ ...snapshot, modo: 'teste' }) });
  const uc = new ExecutarAcaoUseCase(
    { obterSnapshotParaAcao: vi.fn(async () => snapshot) } as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    { telefoneDoContatoEmAtendimento: vi.fn(async () => '+5548999990000'), contatoIdEmAtendimento: vi.fn(async () => 'contato-1') } as unknown as AtendimentoApi,
    { registrar: vi.fn(async () => undefined) } as unknown as AuditoriaApi,
    {
      inserir: async (_c, r) => (registros.push(r), true),
      buscarPorChave: async () => null,
      listarPorRequestId: async (_c, tid, rid) => registros.filter((x) => x.tenantId === tid && x.requestId === rid).map((r) => ({ ...r, id: 'x', criadoEm: new Date() }) as RegistroAcao),
      listar: async () => ({ itens: [], proximoCursor: null }),
    },
    { MODO_DEMONSTRACAO: false } as Ambiente,
    consultaTeste,
    new EstrategiaAcaoFactory(),
    new TravaMemoria(),
    vinculosEmMemoria(),
  );
  const roda = (acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) =>
    uc.executar(ctxSistema, pedidoBase({ acao, parametros, modo: 'teste', ...extra }));
  return { roda, chamadas, fetchFn, registros };
}

const nomesFicticios = () => Object.values(CATALOGO_SIMULADO).flat().map((i) => i.nome);

describe('chat de teste: consultas de lista usam o catálogo real da empresa', () => {
  it('equipes, atendentes, etiquetas e painel vêm do canal (GET), sem nenhum nome fictício', async () => {
    const m = montar();
    const equipes = await m.roda('listar_equipes');
    const atendentes = await m.roda('listar_atendentes');
    const etiquetas = await m.roda('listar_etiquetas');
    expect(equipes).toMatchObject({ sucesso: true, simulada: true });
    expect((equipes.dados as DadosLista).itens).toEqual([{ id: 'dep-9', nome: 'Equipe Zeta Real' }]);
    expect((atendentes.dados as DadosLista).itens).toEqual([{ id: 'ag-9', nome: 'Atendente Omega Real' }]);
    expect((etiquetas.dados as DadosLista).itens).toEqual([{ id: 'tag-9', nome: 'Etiqueta Sigma Real' }]);
    const painel = await m.roda('consultar_painel_crm', { painel_id: 'p-9' });
    expect(painel.sucesso).toBe(true);
    expect((painel.dados as DadosPainel).etapas.itens).toEqual([{ id: 'et-9', nome: 'Etapa Real' }]);
    expect((painel.dados as DadosPainel).motivos_perda.itens).toEqual([{ id: 'mot-9', nome: 'Motivo Real' }]);
    const texto = JSON.stringify([equipes, atendentes, etiquetas, painel]);
    for (const nome of nomesFicticios()) expect(texto).not.toContain(nome);
    expect(m.chamadas.length).toBeGreaterThan(0);
    expect(m.chamadas.every((c) => c.metodo === 'GET')).toBe(true);
  });

  it('sem credencial do Uppchannel: indisponível, sem nomes fictícios e sem chamada ao canal', async () => {
    const m = montar({ token: null });
    for (const [acao, parametros] of [['listar_equipes', {}], ['listar_atendentes', {}], ['listar_etiquetas', {}], ['consultar_painel_crm', { painel_id: 'p-9' }]] as Array<[AcaoGateway, Record<string, string>]>) {
      const r = await m.roda(acao, parametros);
      expect(r.sucesso).toBe(false);
      for (const nome of nomesFicticios()) expect(JSON.stringify(r)).not.toContain(nome);
    }
    expect(m.fetchFn).not.toHaveBeenCalled();
  });

  it('canal com erro: a mesma indisponibilidade, sem lista de reserva', async () => {
    const m = montar({ fetchFalha: true });
    const r = await m.roda('listar_etiquetas');
    expect(r.sucesso).toBe(false);
    expect(r.dados).toBeNull();
    for (const nome of nomesFicticios()) expect(JSON.stringify(r)).not.toContain(nome);
  });

  it('consulta que falha: `detalhe` é o texto para a pessoa (tela do teste e histórico); a instrução do modelo vai só em `detalheModelo`', async () => {
    for (const [acao, parametros] of [['listar_etiquetas', {}], ['consultar_painel_crm', { painel_id: 'p-9' }]] as Array<[AcaoGateway, Record<string, string>]>) {
      const m = montar({ fetchFalha: true });
      const r = await m.roda(acao, parametros);
      expect(r.sucesso, acao).toBe(false);
      expect(r.detalhe, acao).toBe('A consulta não está disponível agora.');
      // Nada que fale com o modelo ("siga a conversa", "o contato", "não cite erro") chega à tela.
      expect(r.detalhe, acao).not.toMatch(/siga a conversa|contato|tentar de novo|sem citar|detalhe técnico/i);
      expect(r.detalheModelo, acao).toMatch(/siga a conversa sem usar este dado/);
      expect(r.detalheModelo, acao).not.toBe(r.detalhe);
      // O histórico da ação (`action_logs`) guarda o texto da pessoa, nunca a instrução.
      expect(m.registros.at(-1)?.detalhe, acao).toBe('A consulta não está disponível agora.');
    }
  });

  it('ações com efeito continuam simuladas: o canal só recebe as consultas (GET), nunca PUT nem POST', async () => {
    const m = montar();
    const resultados = [
      await m.roda('transferir_atendimento', { tipo: 'equipe', id: 'dep-9' }),
      await m.roda('concluir_atendimento'),
      await m.roda('atualizar_contato', { nome: 'Fulano de Teste', etiqueta_id: 'tag-9' }),
      await m.roda('criar_card_crm', { etapa_id: 'et-9', titulo: 'Card de teste' }),
    ];
    for (const r of resultados) expect(r.simulada).toBe(true);
    expect(m.chamadas.filter((c) => c.metodo !== 'GET')).toEqual([]);
  });
});
