import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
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

const CONFIG_CRM = {
  painel: { id: 'painel-9', nome: 'Vendas' },
  etapas: [
    { chave: 'novo', id: 'et-1', nome: 'Novo', quandoUsar: 'Primeiro contato' },
    { chave: 'proposta', id: 'et-3', nome: 'Proposta enviada' },
  ],
  permitirMover: true,
  permitirAnotar: true,
  resultado: { permitirGanho: true, permitirPerdido: true, motivos: [{ chave: 'preco', id: 'mot-5', nome: 'Preço' }] },
};
const HABILIDADES = ['consultar_base', 'criar_card_crm'];

function montar(opcoes: { config?: unknown; demo?: boolean; criar?: ResultadoCriarCardCanal; habilidades?: string[] } = {}) {
  const registros: NovoRegistroAcao[] = [];
  const criarCard = vi.fn(async (): Promise<ResultadoCriarCardCanal> => opcoes.criar ?? { sucesso: true, detalhe: 'Card criado.', cardId: 'card-123' });
  const moverCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'Card movido.' }));
  const anotarCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'Anotação registrada no card.' }));
  const marcarResultadoCard = vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'ok' }));
  const canal = { tipo: opcoes.demo ? 'simulado' : CANAL_UPPCHANNEL_GRAVADO, acoes: { criarCard, moverCard, anotarCard, marcarResultadoCard } };
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const config = opcoes.config === undefined ? CONFIG_CRM : opcoes.config;
  const snapshot: SnapshotAcao = snapshotBase({ habilidades: opcoes.habilidades ?? HABILIDADES, configAcoes: { criar_card_crm: config as Record<string, unknown> } });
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
  it('cria o card na PRIMEIRA etapa, com contato e sessão, grava o vínculo e não devolve texto do card', async () => {
    const m = montar();
    const r = await roda(m, 'criar_card_crm', { titulo: '  Lead   da Maria ', descricao: 'Quer uma proposta' });
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(m.criarCard).toHaveBeenCalledWith(expect.objectContaining({ tenantId }), { etapaId: 'et-1', titulo: 'Lead da Maria', descricao: 'Quer uma proposta', contatoId: 'contato-77', conversaId: 'conv-1' });
    expect(r.detalhe).toContain('novo');
    expect(r.detalhe).not.toMatch(/Maria|proposta|et-1|card-123/);
    expect([...m.vinculos.linhas.values()]).toEqual([{ cardId: 'card-123', painelId: 'painel-9', contatoId: 'contato-77' }]);
  });

  it('segunda criação na mesma conversa (outra execução): sucesso informando que já existe, sem chamar o canal', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'Primeiro' });
    const r = await roda(m, 'criar_card_crm', { titulo: 'Segundo' });
    expect(r.sucesso).toBe(true);
    expect(r.detalhe).toMatch(/Já existe/);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
    expect(m.vinculos.linhas.size).toBe(1);
  });

  it('título vazio, longo demais ou descrição longa: recusa clara, sem canal e sem vínculo', async () => {
    const m = montar();
    expect((await roda(m, 'criar_card_crm', { titulo: '   ' })).detalhe).toMatch(/título/);
    expect((await roda(m, 'criar_card_crm', { titulo: 'x'.repeat(121) })).detalhe).toMatch(/120/);
    expect((await roda(m, 'criar_card_crm', { titulo: 'ok', descricao: 'y'.repeat(1001) })).detalhe).toMatch(/1000/);
    expect(m.criarCard).not.toHaveBeenCalled();
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('sem a habilidade, ou painel configurado sem etapas e sem etapa informada: recusa', async () => {
    const semHab = montar({ habilidades: ['consultar_base'] });
    for (const [acao, p] of [['criar_card_crm', { titulo: 'a' }], ['anotar_card', { texto: 'a' }]] as const) {
      expect((await roda(semHab, acao, p)).detalhe).toMatch(/não está liberada/);
    }
    expect(semHab.criarCard).not.toHaveBeenCalled();
    const incompleta = montar({ config: { painel: { id: 'p', nome: 'P' }, etapas: [] } });
    expect((await roda(incompleta, 'criar_card_crm', { titulo: 'a' })).detalhe).toMatch(/id da etapa/);
    expect(incompleta.criarCard).not.toHaveBeenCalled();
  });

  it('resposta sem id do card: "não confirmada", sem vínculo e sem nova tentativa', async () => {
    const m = montar({ criar: { sucesso: false, incerta: true, detalhe: 'Ação não confirmada: sem id.' } });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r.sucesso).toBe(false);
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('falha clara do canal: nada é vinculado', async () => {
    const m = montar({ criar: { sucesso: false, detalhe: 'O Uppchannel recusou o pedido para criar o card (HTTP 400).' } });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r).toMatchObject({ sucesso: false });
    expect(r.detalhe).not.toMatch(/não confirmada/i);
    expect(m.vinculos.linhas.size).toBe(0);
  });

  it('auditoria sem título, descrição nem contato; só ids e a chave da etapa', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta' });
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
      ['alterar_card_crm', { etapa: 'proposta' }],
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
    expect((await roda(m, 'criar_card_crm', { titulo: 'a' }, { requestId })).sucesso).toBe(true);
    const r = await roda(m, 'alterar_card_crm', { etapa: ' PROPOSTA ' }, { requestId });
    expect(r.sucesso).toBe(true);
    expect(m.moverCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'et-3');
    expect(r.detalhe).toContain('proposta');
    expect(r.detalhe).not.toMatch(/et-3|card-123/);
  });

  it('mover: etapa fora da lista lista as chaves; sem permissão recusa; o canal não é chamado', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a' });
    const fora = await roda(m, 'alterar_card_crm', { etapa: 'inventada' });
    expect(fora.sucesso).toBe(false);
    expect(fora.detalhe).toMatch(/novo, proposta/);
    expect(fora.detalhe).not.toMatch(/inventada/);
    const sem = montar({ config: { ...CONFIG_CRM, permitirMover: false } });
    await roda(sem, 'criar_card_crm', { titulo: 'a' });
    expect((await roda(sem, 'alterar_card_crm', { etapa: 'proposta' })).detalhe).toMatch(/não pode mover/);
    expect(m.moverCard).not.toHaveBeenCalled();
    expect(sem.moverCard).not.toHaveBeenCalled();
  });

  it('anotar: grava no card vinculado; recusa vazio, acima de 1000 e sem permissão', async () => {
    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect((await roda(m, 'anotar_card', { texto: 'Cliente pediu retorno' })).sucesso).toBe(true);
    expect(m.anotarCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'Cliente pediu retorno');
    expect((await roda(m, 'anotar_card', { texto: '  ' }, { requestId: 'r2' })).detalhe).toMatch(/texto da anotação/);
    expect((await roda(m, 'anotar_card', { texto: 'z'.repeat(1001) }, { requestId: 'r3' })).detalhe).toMatch(/1000/);
    const sem = montar({ config: { ...CONFIG_CRM, permitirAnotar: undefined } });
    await roda(sem, 'criar_card_crm', { titulo: 'a' });
    expect((await roda(sem, 'anotar_card', { texto: 'x' })).detalhe).toMatch(/não pode anotar/);
  });

  it('resultado: ganho e perdido vêm desligados por padrão; perdido exige um motivo da lista', async () => {
    const padrao = montar({ config: { painel: CONFIG_CRM.painel, etapas: CONFIG_CRM.etapas } });
    await roda(padrao, 'criar_card_crm', { titulo: 'a' });
    expect((await roda(padrao, 'marcar_resultado_card', { resultado: 'ganho' })).detalhe).toMatch(/não pode marcar/);

    const m = montar();
    await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido' }, { requestId: 'a1' })).detalhe).toMatch(/id do motivo da perda/);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo: 'nada' }, { requestId: 'a2' })).detalhe).toMatch(/fora da lista/);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'sei-la' }, { requestId: 'a3' })).detalhe).toMatch(/ganho, perdido/);
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    const ok = await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo: 'PRECO' }, { requestId: 'a4' });
    expect(ok.sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenCalledWith(expect.anything(), 'card-123', 'perdido', 'mot-5');
    const ganho = await roda(m, 'marcar_resultado_card', { resultado: 'ganho' }, { requestId: 'a5' });
    expect(ganho.sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenLastCalledWith(expect.anything(), 'card-123', 'ganho', null);
  });

  it('só perdido liberado: ganho é recusado', async () => {
    const m = montar({ config: { ...CONFIG_CRM, resultado: { permitirPerdido: true, motivos: CONFIG_CRM.resultado.motivos } } });
    await roda(m, 'criar_card_crm', { titulo: 'a' });
    const r = await roda(m, 'marcar_resultado_card', { resultado: 'ganho' });
    expect(r.sucesso).toBe(false);
    expect(r.detalhe).toMatch(/Resultados válidos: perdido/);
  });

  it('nenhuma delas encerra o atendimento: depois de mover ainda dá para anotar na mesma execução', async () => {
    const m = montar();
    const requestId = 'req-sem-encerrar';
    await roda(m, 'criar_card_crm', { titulo: 'a' }, { requestId });
    await roda(m, 'alterar_card_crm', { etapa: 'proposta' }, { requestId });
    expect((await roda(m, 'anotar_card', { texto: 'nota' }, { requestId })).sucesso).toBe(true);
  });

  it('a mesma ação duas vezes na mesma execução: idempotente, devolve o primeiro resultado e o canal é chamado uma vez', async () => {
    const m = montar();
    const requestId = 'req-repetida';
    await roda(m, 'criar_card_crm', { titulo: 'a' }, { requestId });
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
    const semCard = await t('alterar_card_crm', { etapa: 'proposta' }, 'r1');
    expect(semCard).toMatchObject({ sucesso: false, simulada: true });
    expect(semCard.detalhe).toMatch(/CARD_INEXISTENTE/);
    const criado = await t('criar_card_crm', { titulo: 'a' }, 'r2');
    expect(criado).toMatchObject({ sucesso: true, simulada: true });
    expect((await t('criar_card_crm', { titulo: 'b' }, 'r3')).detalhe).toMatch(/Já existe/);
    expect(await t('alterar_card_crm', { etapa: 'proposta' }, 'r4')).toMatchObject({ sucesso: true, simulada: true });
    expect((await t('marcar_resultado_card', { resultado: 'perdido', motivo: 'preco' }, 'r5')).sucesso).toBe(true);
    for (const f of [m.criarCard, m.moverCard, m.anotarCard, m.marcarResultadoCard]) expect(f).not.toHaveBeenCalled();
    expect(m.atendimento.contatoIdEmAtendimento).not.toHaveBeenCalled();
    // O vínculo do teste é fictício e não vale para a conversa real de mesmo id.
    const [chave] = [...m.vinculos.linhas.keys()];
    expect(chave).toContain('|true');
    const real = await roda(m, 'alterar_card_crm', { etapa: 'proposta' }, { conversaId: 'teste-1', requestId: 'r6' });
    expect(real.detalhe).toMatch(/CARD_INEXISTENTE/);
  });

  it('demonstração (canal simulado): grava vínculo marcado como simulado e não lê o contato do atendimento', async () => {
    const m = montar({ demo: true });
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect([...m.vinculos.linhas.keys()][0]).toContain('|true');
    expect(m.atendimento.contatoIdEmAtendimento).not.toHaveBeenCalled();
  });

  it('o id do contato indisponível não impede o card: nasce sem contato', async () => {
    const m = montar();
    m.atendimento.contatoIdEmAtendimento.mockRejectedValueOnce(new Error('fila fora'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ contatoId: null }));
    expect([...m.vinculos.linhas.values()][0]).toMatchObject({ contatoId: null });
  });
});

describe('chat de teste igual à produção para o modelo', () => {
  const sequencia: Array<[AcaoGateway, Record<string, string>]> = [
    ['criar_card_crm', { titulo: 'Lead' }],
    ['alterar_card_crm', { etapa: 'proposta' }],
    ['anotar_card', { texto: 'Quer proposta' }],
    ['marcar_resultado_card', { resultado: 'ganho' }],
    ['marcar_resultado_card', { resultado: 'perdido', motivo: 'preco' }],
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
    await roda(m, 'criar_card_crm', { titulo: 'a' });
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
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r.sucesso).toBe(true);
    expect(espia).toHaveBeenCalledTimes(2);
    expect(m.vinculos.linhas.size).toBe(1);
    expect(orfaos(m)).toHaveLength(0);
  });

  it('vínculo falha nas duas tentativas: o resultado da ação não muda e a auditoria registra crm.card_orfao só com ids', async () => {
    const normal = await roda(montar(), 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta' }, { conversaId: 'conv-9' });
    const m = montar();
    vi.spyOn(m.vinculos, 'gravar').mockRejectedValue(new Error('banco fora; telefone 5548999990000'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'Titulo secreto', descricao: 'Descricao secreta' }, { conversaId: 'conv-9' });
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
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r.sucesso).toBe(true);
    expect(m.vinculos.gravar).toHaveBeenCalledTimes(1);
    expect(orfaos(m)).toHaveLength(1);
    expect(orfaos(m)[0]).toMatchObject({ mudancas: { motivo: 'vinculo_ja_existia' } });
  });

  it('falha da própria auditoria do órfão não muda o resultado da ação', async () => {
    const normal = await roda(montar(), 'criar_card_crm', { titulo: 'a' });
    const m = montar();
    vi.spyOn(m.vinculos, 'gravar').mockRejectedValue(new Error('x'));
    m.auditoria.registrar.mockRejectedValue(new Error('auditoria fora'));
    const r = await roda(m, 'criar_card_crm', { titulo: 'a' });
    expect(r).toEqual(normal);
    expect(r.sucesso).toBe(true);
  });
});
