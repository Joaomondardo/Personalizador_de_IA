import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { Canal, CanaisApi, ResultadoAcaoCanal, ResultadoCriarCardCanal } from '../../canais/application/api/canais.api';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import type { AcaoGateway, PedidoAcao, RegistroAcao } from '../domain/acao';
import { agenteId, ctxSistema, pedido as pedidoBase, snapshotBase, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

const PAINEL = { id: 'painel-9', nome: 'Vendas' };
const ETAPAS = [
  { chave: 'novo', id: 'et-1', nome: 'Novo' },
  { chave: 'proposta', id: 'et-3', nome: 'Proposta enviada' },
];
const MOTIVOS = [{ chave: 'preco', id: 'mot-5', nome: 'Preço' }];
/** Cada ação com a sua configuração: criar no painel e nas etapas, mover para as mesmas etapas, perder com os motivos da lista. */
const CONFIG_CRM: Record<string, Record<string, unknown>> = {
  criar_card_crm: { painel: PAINEL, etapas: ETAPAS },
  alterar_card_crm: { etapas: ETAPAS },
  marcar_resultado_card: { motivos: MOTIVOS },
};
const HABILIDADES = ['consultar_base', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];
/** As mesmas habilidades sem uma delas. */
const sem = (chave: string) => HABILIDADES.filter((h) => h !== chave);

function montar(opcoes: { config?: Record<string, Record<string, unknown>>; demo?: boolean; criar?: ResultadoCriarCardCanal; habilidades?: string[] } = {}) {
  const registros: NovoRegistroAcao[] = [];
  const criarCard = vi.fn(async (): Promise<ResultadoCriarCardCanal> => opcoes.criar ?? { sucesso: true, detalhe: 'Card criado.', cardId: 'card-123' });
  const moverCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'Card movido.' }));
  const anotarCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'Anotação registrada no card.' }));
  const marcarResultadoCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'ok' }));
  const canal = { tipo: opcoes.demo ? 'simulado' : CANAL_UPPCHANNEL, acoes: { criarCard, moverCard, anotarCard, marcarResultadoCard } };
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const snapshot: SnapshotAcao = snapshotBase({ habilidades: opcoes.habilidades ?? HABILIDADES, configAcoes: opcoes.config ?? CONFIG_CRM });
  const agentes = { obterSnapshotParaAcao: vi.fn(async () => snapshot) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const atendimento = {
    telefoneDoContatoEmAtendimento: vi.fn(async (): Promise<string | null> => '+5548999990000'),
    contatoIdEmAtendimento: vi.fn(async (): Promise<string | null> => 'contato-77'),
  };
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  consultaTeste.registrar({ obter: async () => ({ ...snapshot, modo: 'teste' }) });
  const vinculos = vinculosEmMemoria();
  const uc = new ExecutarAcaoUseCase(
    agentes as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    atendimento as unknown as AtendimentoApi,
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
    vinculos,
  );
  return { uc, registros, criarCard, moverCard, anotarCard, marcarResultadoCard, auditoria, atendimento, vinculos };
}

type M = ReturnType<typeof montar>;
const roda = (m: M, acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) =>
  m.uc.executar(ctxSistema, pedidoBase({ acao, parametros, ...extra }));

describe('criar_card_crm', () => {
  it('cria o card na etapa informada, com contato e sessão, grava o vínculo e não devolve texto do card', async () => {
    const m = montar();
    const r = await roda(m, 'criar_card_crm', { titulo: '  Lead   da Maria ', descricao: 'Quer uma proposta', etapa_id: 'et-1' });
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(m.criarCard).toHaveBeenCalledWith(expect.objectContaining({ tenantId }), { etapaId: 'et-1', titulo: 'Lead da Maria', descricao: 'Quer uma proposta', contatoId: 'contato-77', conversaId: 'conv-1' });
    expect(r.detalhe).toContain('novo');
    expect(r.detalhe).not.toMatch(/Maria|proposta|et-1|card-123/);
    expect([...m.vinculos.linhas.values()]).toEqual([{ cardId: 'card-123', painelId: 'painel-9', contatoId: 'contato-77' }]);
  });

  it('segunda criação na mesma conversa (outra execução): sucesso informando que já existe, sem chamar o canal', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'Primeiro', etapa_id: 'et-1' });
    const r = await roda(m, 'criar_card_crm', { titulo: 'Segundo', etapa_id: 'et-1' });
    expect(r.sucesso).toBe(true);
    expect(r.detalhe).toMatch(/Já existe/);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(m.vinculos.linhas.size).toBe(1);
  });

  it('título vazio, longo demais ou descrição longa: recusa clara, sem canal e sem vínculo', async () => {
    const m = montar();
    expect((await roda(m, 'criar_card_crm', { titulo: '   ', etapa_id: 'et-1' })).detalhe).toMatch(/título/);
    expect((await roda(m, 'criar_card_crm', { titulo: 'x'.repeat(121), etapa_id: 'et-1' })).detalhe).toMatch(/120/);
    expect((await roda(m, 'criar_card_crm', { titulo: 'ok', descricao: 'y'.repeat(1001), etapa_id: 'et-1' })).detalhe).toMatch(/1000/);
    expect(m.criarCard).not.toHaveBeenCalled();
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('sem a habilidade, ou sem etapa informada (com ou sem etapas na configuração): recusa', async () => {
    const semHab = montar({ habilidades: ['consultar_base'] });
    for (const [acao, p] of [['criar_card_crm', { titulo: 'a', etapa_id: 'et-1' }], ['anotar_card', { texto: 'a' }]] as const) {
      expect((await roda(semHab, acao, p)).detalhe).toMatch(/não está liberada/);
    }
    expect(semHab.criarCard).not.toHaveBeenCalled();
    // Painel configurado sem etapas não é limite: o painel e a etapa vêm por id, e sem a etapa a criação é recusada.
    const incompleta = montar({ config: { criar_card_crm: { painel: { id: 'p', nome: 'P' }, etapas: [] } } });
    expect((await roda(incompleta, 'criar_card_crm', { titulo: 'a', painel_id: 'p' })).detalhe).toMatch(/id da etapa/);
    expect(incompleta.criarCard).not.toHaveBeenCalled();
    // Com etapas na configuração a etapa também precisa vir: o card nunca nasce numa etapa escolhida pelo gateway.
    const limitada = montar();
    expect((await roda(limitada, 'criar_card_crm', { titulo: 'a' })).detalhe).toMatch(/id da etapa/);
    expect(limitada.criarCard).not.toHaveBeenCalled();
  });

  it('resposta sem id do card: "não confirmada", sem vínculo e sem nova tentativa', async () => {
    const m = montar({ criar: { sucesso: false, incerta: true, detalhe: 'Ação não confirmada: sem id.' } });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r.sucesso).toBe(false);
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('falha clara do canal: nada é vinculado', async () => {
    const m = montar({ criar: { sucesso: false, detalhe: 'O Uppchannel recusou o pedido para criar o card (HTTP 400).' } });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r).toMatchObject({ sucesso: false });
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(r.detalhe).not.toMatch(/não confirmada/i);
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('auditoria sem título, descrição nem contato; só ids e a chave da etapa', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta', etapa_id: 'et-1' });
    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
    const arg = JSON.stringify(m.auditoria.registrar.mock.calls[0]);
    expect(arg).toContain('criar_card_crm');
    expect(arg).toContain('novo');
    expect(arg).not.toMatch(/secret|contato-77|card-123/);
    expect(JSON.stringify(m.registros)).not.toMatch(/secret|contato-77/);
  });
});

describe('mover, anotar e marcar resultado', () => {
  it('sem card vinculado: erro claro CARD_INEXISTENTE para as três, e nenhum card escondido é criado', async () => {
    const m = montar();
    for (const [acao, p] of [
      ['alterar_card_crm', { etapa_id: 'et-3' }],
      ['anotar_card', { texto: 'Nota' }],
      ['marcar_resultado_card', { resultado: 'ganho' }],
    ] as const) {
      const r = await roda(m, acao, p);
      expect(r.sucesso, acao).toBe(false);
      expect(r.detalhe, acao).toMatch(/CARD_INEXISTENTE/);
      expect(r.detalhe, acao).toMatch(/Crie o card antes/);
    }
    expect(m.criarCard).not.toHaveBeenCalled();
    expect(m.moverCard).not.toHaveBeenCalled();
    expect(m.anotarCard).not.toHaveBeenCalled();
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('criar e mover na MESMA execução: o vínculo gravado pela criação já vale para o mover', async () => {
    const m = montar();
    const requestId = 'req-mesma-execucao';
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' }, { requestId })).sucesso).toBe(true);
    const r = await roda(m, 'alterar_card_crm', { etapa_id: ' et-3 ' }, { requestId });
    expect(r.sucesso).toBe(true);
    expect(m.moverCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'et-3');
    expect(r.detalhe).toContain('proposta');
    expect(r.detalhe).not.toMatch(/et-3|card-123/);
  });

  it('mover: etapa fora da lista é recusada sem repetir o id; sem a habilidade recusa; o canal não é chamado', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    const fora = await roda(m, 'alterar_card_crm', { etapa_id: 'et-inventada' });
    expect(fora).toMatchObject({ sucesso: false, repetivel: true });
    expect(fora.detalhe).toMatch(/etapas permitidas/);
    expect(fora.detalhe).not.toMatch(/inventada/);
    const semMover = montar({ habilidades: sem('alterar_card_crm') });
    await roda(semMover, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect((await roda(semMover, 'alterar_card_crm', { etapa_id: 'et-3' })).detalhe).toMatch(/não está liberada/);
    expect(m.moverCard).not.toHaveBeenCalled();
    expect(semMover.moverCard).not.toHaveBeenCalled();
  });

  it('anotar: grava no card vinculado; recusa vazio, acima de 1000 e sem a habilidade', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect((await roda(m, 'anotar_card', { texto: 'Cliente pediu retorno' })).sucesso).toBe(true);
    expect(m.anotarCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'Cliente pediu retorno');
    expect((await roda(m, 'anotar_card', { texto: '  ' }, { requestId: 'r2' })).detalhe).toMatch(/texto da anotação/);
    expect((await roda(m, 'anotar_card', { texto: 'z'.repeat(1001) }, { requestId: 'r3' })).detalhe).toMatch(/1000/);
    const semAnotar = montar({ habilidades: sem('anotar_card') });
    await roda(semAnotar, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect((await roda(semAnotar, 'anotar_card', { texto: 'x' })).detalhe).toMatch(/não está liberada/);
    expect(semAnotar.anotarCard).not.toHaveBeenCalled();
  });

  it('resultado: sem a habilidade não marca; perdido exige um motivo_id da lista; ganho e perdido valem os dois', async () => {
    const semResultado = montar({ habilidades: sem('marcar_resultado_card') });
    await roda(semResultado, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect((await roda(semResultado, 'marcar_resultado_card', { resultado: 'ganho' })).detalhe).toMatch(/não está liberada/);
    expect(semResultado.marcarResultadoCard).not.toHaveBeenCalled();

    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido' }, { requestId: 'a1' })).detalhe).toMatch(/id do motivo da perda/);
    const fora = await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-nada' }, { requestId: 'a2' });
    expect(fora.detalhe).toMatch(/motivos de perda permitidos/);
    expect(fora.detalhe).not.toMatch(/mot-nada/);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'sei-la' }, { requestId: 'a3' })).detalhe).toMatch(/ganho, perdido/);
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    const ok = await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-5' }, { requestId: 'a4' });
    expect(ok.sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'perdido', 'mot-5');
    const ganho = await roda(m, 'marcar_resultado_card', { resultado: 'ganho' }, { requestId: 'a5' });
    expect(ganho.sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenLastCalledWith(expect.anything(), 'card-123', 'ganho', null);
  });

  it('nenhuma delas encerra o atendimento: depois de mover ainda dá para anotar na mesma execução', async () => {
    const m = montar();
    const requestId = 'req-sem-encerrar';
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' }, { requestId });
    await roda(m, 'alterar_card_crm', { etapa_id: 'et-3' }, { requestId });
    expect((await roda(m, 'anotar_card', { texto: 'nota' }, { requestId })).sucesso).toBe(true);
  });

  it('a mesma ação duas vezes na mesma execução: idempotente, devolve o primeiro resultado e o canal é chamado uma vez', async () => {
    const m = montar();
    const requestId = 'req-repetida';
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' }, { requestId });
    await roda(m, 'anotar_card', { texto: 'um' }, { requestId });
    const r = await roda(m, 'anotar_card', { texto: 'dois' }, { requestId });
    expect(r.sucesso).toBe(true);
    expect(m.anotarCard).toHaveBeenCalledTimes(1);
    expect(m.anotarCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'um');
  });
});

describe('modo teste e demonstração', () => {
  it('teste: tudo simulado, o canal nunca é chamado, e o vínculo fictício dá a mesma regra (mover sem criar falha)', async () => {
    const m = montar();
    const t = (acao: AcaoGateway, parametros: Record<string, string>, requestId: string) => roda(m, acao, parametros, { modo: 'teste', conversaId: 'teste-1', requestId });
    const semCard = await t('alterar_card_crm', { etapa_id: 'et-3' }, 'r1');
    expect(semCard).toMatchObject({ sucesso: false, simulada: true });
    expect(semCard.detalhe).toMatch(/CARD_INEXISTENTE/);
    const criado = await t('criar_card_crm', { titulo: 'a', etapa_id: 'et-1' }, 'r2');
    expect(criado).toMatchObject({ sucesso: true, simulada: true });
    expect((await t('criar_card_crm', { titulo: 'b', etapa_id: 'et-1' }, 'r3')).detalhe).toMatch(/Já existe/);
    expect(await t('alterar_card_crm', { etapa_id: 'et-3' }, 'r4')).toMatchObject({ sucesso: true, simulada: true });
    expect((await t('marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-5' }, 'r5')).sucesso).toBe(true);
    for (const f of [m.criarCard, m.moverCard, m.anotarCard, m.marcarResultadoCard]) expect(f).not.toHaveBeenCalled();
    expect(m.atendimento.contatoIdEmAtendimento).not.toHaveBeenCalled();
    // O vínculo do teste é fictício e não vale para a conversa real de mesmo id.
    const [chave] = [...m.vinculos.linhas.keys()];
    expect(chave).toContain('|true');
    const real = await roda(m, 'alterar_card_crm', { etapa_id: 'et-3' }, { conversaId: 'teste-1', requestId: 'r6' });
    expect(real.detalhe).toMatch(/CARD_INEXISTENTE/);
  });

  it('demonstração (canal simulado): grava vínculo marcado como simulado e não lê o contato do atendimento', async () => {
    const m = montar({ demo: true });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect([...m.vinculos.linhas.keys()][0]).toContain('|true');
    expect(m.atendimento.contatoIdEmAtendimento).not.toHaveBeenCalled();
  });

  it('o id do contato indisponível não impede o card: nasce sem contato', async () => {
    const m = montar();
    m.atendimento.contatoIdEmAtendimento.mockRejectedValueOnce(new Error('fila fora'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ contatoId: null }));
    expect([...m.vinculos.linhas.values()][0]).toMatchObject({ contatoId: null });
  });
});

describe('chat de teste igual à produção para o modelo', () => {
  const sequencia: Array<[AcaoGateway, Record<string, string>]> = [
    ['criar_card_crm', { titulo: 'Lead', etapa_id: 'et-1' }],
    ['alterar_card_crm', { etapa_id: 'et-3' }],
    ['anotar_card', { texto: 'Quer proposta' }],
    ['marcar_resultado_card', { resultado: 'ganho' }],
    ['marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-5' }],
  ];

  it('no teste o modelo recebe o mesmo texto de sucesso da produção; o aviso de simulação fica só em `detalhe`', async () => {
    const real = montar();
    const teste = montar();
    for (const [acao, parametros] of sequencia) {
      const p = await roda(real, acao, parametros);
      const t = await roda(teste, acao, parametros, { modo: 'teste' });
      expect(p.sucesso, acao).toBe(true);
      expect(p.detalheModelo, acao).toBeUndefined();
      expect(t).toMatchObject({ sucesso: true, simulada: true });
      expect(t.detalheModelo, acao).toBe(p.detalhe);
      expect(t.detalhe, acao).toMatch(/simulad.*Nada foi alterado no Uppchannel/);
      expect(t.detalheModelo, acao).not.toMatch(/simulad|teste|Nada foi alterado/i);
    }
    expect(teste.criarCard).not.toHaveBeenCalled();
    expect(teste.moverCard).not.toHaveBeenCalled();
    expect(teste.anotarCard).not.toHaveBeenCalled();
    expect(teste.marcarResultadoCard).not.toHaveBeenCalled();
    // O `action_logs` (a tela) guarda o aviso, nunca o texto do modelo.
    expect(teste.registros.every((r) => /simulad/i.test(r.detalhe))).toBe(true);
  });

  it('erro de validação e falta de card chegam como erro, sem texto de sucesso', async () => {
    const m = montar();
    const semCard = await roda(m, 'anotar_card', { texto: 'x' }, { modo: 'teste' });
    expect(semCard).toMatchObject({ sucesso: false, simulada: true });
    expect(semCard.detalhe).toMatch(/CARD_INEXISTENTE/);
    expect(semCard.detalheModelo).toBeUndefined();
    const invalida = await roda(m, 'criar_card_crm', { titulo: '  ' }, { modo: 'teste' });
    expect(invalida).toMatchObject({ sucesso: false });
    expect(invalida.detalheModelo).toBeUndefined();
  });
});

describe('isolamento', () => {
  it('o vínculo de um agente não vale para outro agente na mesma conversa', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(m.vinculos.linhas.size).toBe(1);
    expect([...m.vinculos.linhas.keys()][0]).toContain(agenteId);
  });
});

describe('card órfão (pendência 4.2)', () => {
  const orfaos = (m: M) => m.auditoria.registrar.mock.calls.map((c) => (c as unknown as [unknown, { tipo: string }])[1]).filter((e) => e.tipo === 'crm.card_orfao');

  it('vínculo falha uma vez: a segunda tentativa grava e não há card órfão', async () => {
    const m = montar();
    const gravar = m.vinculos.gravar.bind(m.vinculos);
    const espia = vi.spyOn(m.vinculos, 'gravar').mockRejectedValueOnce(new Error('banco fora'));
    espia.mockImplementation(gravar);
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r.sucesso).toBe(true);
    expect(espia).toHaveBeenCalledTimes(2);
    expect(m.vinculos.linhas.size).toBe(1);
    expect(orfaos(m)).toHaveLength(0);
  });

  it('vínculo falha nas duas tentativas: o resultado da ação não muda e a auditoria registra crm.card_orfao só com ids', async () => {
    const normal = await roda(montar(), 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta', etapa_id: 'et-1' }, { conversaId: 'conv-9' });
    const m = montar();
    vi.spyOn(m.vinculos, 'gravar').mockRejectedValue(new Error('banco fora; telefone 5548999990000'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta', etapa_id: 'et-1' }, { conversaId: 'conv-9' });
    expect(r).toEqual(normal);
    expect(r.sucesso).toBe(true);
    expect(m.vinculos.gravar).toHaveBeenCalledTimes(2);
    const eventos = orfaos(m);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ entidade: 'conversa', entidadeId: 'conv-9', mudancas: { cardId: 'card-123', painelId: 'painel-9', conversaId: 'conv-9', agenteId, motivo: 'falha_ao_gravar' } });
    const texto = JSON.stringify(eventos[0]);
    expect(texto).not.toMatch(/secret|5548|contato-77|banco fora/);
  });

  it('a gravação devolve false (outro card já ligado): registra o órfão com o motivo certo, sem repetir a gravação', async () => {
    const m = montar();
    vi.spyOn(m.vinculos, 'gravar').mockResolvedValue(false);
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r.sucesso).toBe(true);
    expect(m.vinculos.gravar).toHaveBeenCalledTimes(1);
    expect(orfaos(m)).toHaveLength(1);
    expect(orfaos(m)[0]).toMatchObject({ mudancas: { motivo: 'vinculo_ja_existia' } });
  });

  it('falha da própria auditoria do órfão não muda o resultado da ação', async () => {
    const normal = await roda(montar(), 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    const m = montar();
    vi.spyOn(m.vinculos, 'gravar').mockRejectedValue(new Error('x'));
    m.auditoria.registrar.mockRejectedValue(new Error('auditoria fora'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'a', etapa_id: 'et-1' });
    expect(r).toEqual(normal);
    expect(r.sucesso).toBe(true);
  });
});
