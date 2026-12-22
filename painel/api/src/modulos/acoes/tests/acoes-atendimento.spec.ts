import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { Canal, CanaisApi, ResultadoAcaoCanal } from '../../canais/application/api/canais.api';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import type { AcaoGateway, PedidoAcao, RegistroAcao } from '../domain/acao';
import { agenteId, ctxSistema, pedido as pedidoBase, snapshotBase, snapshotId, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

const CONFIG = {
  transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-777', nome: 'Comercial' }] },
  transferir_para_atendente: { destinos: [{ chave: 'maria', id: 'u-42', nome: 'Maria Souza' }] },
  concluir_atendimento: {},
  atualizar_contato: {
    permitirNome: true,
    permitirEmail: true,
    permitirAnotacao: false,
    etiquetas: [{ chave: 'vip', id: 'tag-1', nome: 'VIP' }],
    campos: [
      { chave: 'cidade', nome: 'Cidade', tipo: 'texto' },
      { chave: 'filhos', nome: 'Filhos', tipo: 'numero' },
      { chave: 'plano', nome: 'Plano', tipo: 'opcao', opcoes: ['Basico', 'Premium'] },
    ],
  },
};
const HABILIDADES = ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'atualizar_contato'];

/** Gateway com as estratégias REAIS e um canal-dublê que registra a ordem das chamadas (despedida antes do encerramento). */
function montarReal(opcoes: { snapshot?: Partial<SnapshotAcao>; demo?: boolean; envio?: ResultadoAcaoCanal & { lanca?: boolean } } = {}) {
  const ordem: string[] = [];
  const registros: NovoRegistroAcao[] = [];
  const enviar = vi.fn(async (_c: unknown, e: { conversaId: string; texto: string }) => {
    ordem.push('mensagem');
    if (opcoes.envio?.lanca) throw new Error('boom');
    return opcoes.envio ?? { sucesso: true, detalhe: 'ok' };
  });
  const transferir = vi.fn(async (): Promise<ResultadoAcaoCanal> => (ordem.push('transferir'), { sucesso: true, detalhe: 'Transferido.' }));
  const concluir = vi.fn(async (): Promise<ResultadoAcaoCanal> => (ordem.push('concluir'), { sucesso: true, detalhe: 'Concluído.' }));
  const atualizarContato = vi.fn(async (): Promise<ResultadoAcaoCanal> => (ordem.push('atualizarContato'), { sucesso: true, detalhe: 'Contato atualizado.' }));
  const canal = { tipo: opcoes.demo ? 'simulado' : CANAL_UPPCHANNEL, saida: { enviarMensagem: enviar }, acoes: { transferir, concluir, atualizarContato, consultarContato: vi.fn() } };
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const snapshot = snapshotBase({ habilidades: HABILIDADES, configAcoes: CONFIG, assinatura: 'Ana', ...opcoes.snapshot });
  const agentes = { obterSnapshotParaAcao: vi.fn(async () => snapshot) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const atendimento = { telefoneDoContatoEmAtendimento: vi.fn(async (): Promise<string | null> => '+5548999990000') };
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  consultaTeste.registrar({ obter: async () => ({ ...snapshot, modo: 'teste' }) });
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
    vinculosEmMemoria(),
  );
  return { uc, ordem, registros, enviar, transferir, concluir, atualizarContato, auditoria, atendimento };
}

const ped = (acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) => pedidoBase({ acao, parametros, ...extra });
const roda = (m: ReturnType<typeof montarReal>, acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) => m.uc.executar(ctxSistema, ped(acao, parametros, extra));

describe('transferir_atendimento (gateway real; habilidades transferir_para_equipe e transferir_para_atendente)', () => {
  it('sucesso: despedida assinada ANTES da transferência, uma vez só, com o id conferido contra a configuração (equipe e atendente)', async () => {
    const m = montarReal();
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: '  Vou te passar para o time!  ' });
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(m.ordem).toEqual(['mensagem', 'transferir']);
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.enviar.mock.calls[0]![1]).toEqual({ conversaId: 'conv-1', texto: '*Ana:*\nVou te passar para o time!' });
    expect(m.transferir).toHaveBeenCalledWith(expect.objectContaining({ tenantId }), 'conv-1', { tipo: 'equipe', id: 'eq-777' });
    // O detalhe devolvido ao modelo cita só a chave, nunca o id nem o nome.
    expect(r.detalhe).toContain('comercial');
    expect(r.detalhe).not.toMatch(/eq-777|Comercial|time/);

    const m2 = montarReal();
    await roda(m2, 'transferir_atendimento', { tipo: 'atendente', id: 'u-42', despedida: 'Até já' });
    expect(m2.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'atendente', id: 'u-42' });
  });

  it('sem despedida: transfere sem enviar mensagem; despedida só com espaços também', async () => {
    const m = montarReal();
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: '   ' })).sucesso).toBe(true);
    expect(m.enviar).not.toHaveBeenCalled();
    expect(m.transferir).toHaveBeenCalledTimes(1);
  });

  it('falha ao enviar a despedida não impede a transferência (nem o texto vai ao log)', async () => {
    for (const envio of [{ sucesso: false, detalhe: 'x' }, { sucesso: false, detalhe: 'x', lanca: true }]) {
      const m = montarReal({ envio });
      expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'Tchau' })).sucesso).toBe(true);
      expect(m.transferir).toHaveBeenCalledTimes(1);
    }
  });

  it('id fora da lista é recusado sem repetir o que o modelo mandou; id de um tipo não vale no outro; nada chega ao canal', async () => {
    const m = montarReal();
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777-inventado', despedida: 'oi' });
    expect(r.sucesso).toBe(false);
    expect(r.detalhe).toMatch(/destinos permitidos/);
    expect(r.detalhe).not.toContain('inventado');
    expect((await roda(m, 'transferir_atendimento', { tipo: 'atendente', id: 'eq-777' })).sucesso).toBe(false);
    expect(m.transferir).not.toHaveBeenCalled();
    expect(m.enviar).not.toHaveBeenCalled();
    const vazio = await roda(montarReal(), 'transferir_atendimento', {});
    expect(vazio.sucesso).toBe(false);
  });

  it('sem configuração (ou vazia) não há limite: sem tipo o gateway pede o tipo; com tipo e id transfere', async () => {
    for (const configAcoes of [{}, { transferir_para_equipe: { destinos: [] } }] as Array<Record<string, Record<string, unknown>>>) {
      const m = montarReal({ snapshot: { configAcoes } });
      const r = await roda(m, 'transferir_atendimento', { id: 'qualquer-1' });
      expect(r).toMatchObject({ sucesso: false, repetivel: true });
      expect(r.detalhe).toMatch(/tipo do destino/i);
      expect(m.transferir).not.toHaveBeenCalled();
      expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'qualquer-1' })).sucesso).toBe(true);
      expect(m.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'equipe', id: 'qualquer-1' });
    }
  });

  it('despedida acima de 300 caracteres é recusada (o motor confere antes, o gateway é a garantia); 300 passa', async () => {
    const m = montarReal();
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'a'.repeat(301) })).sucesso).toBe(false);
    expect(m.transferir).not.toHaveBeenCalled();
    expect((await roda(montarReal(), 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'a'.repeat(300) })).sucesso).toBe(true);
  });

  it('habilidade fora do snapshot é recusada', async () => {
    const m = montarReal({ snapshot: { habilidades: ['consultar_base'] } });
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777' })).sucesso).toBe(false);
    expect(m.transferir).not.toHaveBeenCalled();
  });

  it('modo teste: valida tudo, não chama o canal e o detalhe cita só a chave da configuração', async () => {
    const m = montarReal();
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'Tchau' }, { modo: 'teste' });
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect(r.detalhe).toContain('comercial');
    expect(r.detalhe).not.toMatch(/eq-777|Comercial|Tchau/);
    expect(m.enviar).not.toHaveBeenCalled();
    expect(m.transferir).not.toHaveBeenCalled();
    // A validação vale no teste também: id fora da lista é recusado.
    expect((await roda(montarReal(), 'transferir_atendimento', { tipo: 'equipe', id: 'eq-nenhum' }, { modo: 'teste' })).sucesso).toBe(false);
  });

  it('modo teste: o modelo recebe o mesmo texto de sucesso da produção (transferir, concluir, atualizar contato); o aviso fica em `detalhe`', async () => {
    const casos: Array<[Parameters<typeof roda>[1], Record<string, string>]> = [
      ['transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'Tchau' }],
      ['concluir_atendimento', { despedida: 'oi' }],
      ['atualizar_contato', { nome: 'Ana' }],
    ];
    for (const [acao, parametros] of casos) {
      const real = await roda(montarReal(), acao, parametros);
      const teste = await roda(montarReal(), acao, parametros, { modo: 'teste' });
      expect(real.sucesso, acao).toBe(true);
      expect(real.detalheModelo, acao).toBeUndefined();
      expect(teste.detalheModelo, acao).toBe(real.detalhe);
      expect(teste.detalhe, acao).toMatch(/simulad.*Nada foi alterado no Uppchannel/);
      expect(teste.detalheModelo, acao).not.toMatch(/simulad|teste|Nada foi alterado/i);
    }
    // Recusa de validação no teste continua erro, sem texto de modelo.
    const ruim = await roda(montarReal(), 'transferir_atendimento', { tipo: 'equipe', id: 'eq-nenhum' }, { modo: 'teste' });
    expect(ruim.sucesso).toBe(false);
    expect(ruim.detalheModelo).toBeUndefined();
  });

  it('depois de encerrar com sucesso nenhuma outra ação é aceita na mesma execução', async () => {
    const m = montarReal();
    const requestId = 'req-fixo';
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777' }, { requestId })).sucesso).toBe(true);
    expect((await roda(m, 'concluir_atendimento', {}, { requestId })).sucesso).toBe(false);
    expect(m.concluir).not.toHaveBeenCalled();
  });

  it('retentar na MESMA execução depois de uma recusa de validação: a recusa não gasta a tentativa (nada em action_logs); depois de agir, não repete', async () => {
    const m = montarReal();
    const requestId = 'req-retry';
    const ruim = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-inventado' }, { requestId });
    expect(ruim).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.registros).toHaveLength(0);
    const bom = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777' }, { requestId });
    expect(bom.sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledTimes(1);
    expect(m.registros).toHaveLength(1);
    // Já executada: o pedido repetido devolve o registro gravado e o canal não é chamado de novo.
    expect((await roda(m, 'transferir_atendimento', { tipo: 'atendente', id: 'u-42' }, { requestId })).sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledTimes(1);
  });

  it('a auditoria leva só ação, agente, versão, sucesso e a CHAVE do destino', async () => {
    const m = montarReal();
    await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777', despedida: 'Segredo do contato' });
    const evento = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).map((c) => c[1]).find((e) => e.tipo === 'acao.executada');
    expect(evento?.mudancas).toMatchObject({ acao: 'transferir_atendimento', agenteId, snapshotId, sucesso: true, destinoChave: 'comercial' });
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toMatch(/Segredo|eq-777|Maria|Comercial|5548999990000/);
  });
});

describe('concluir_atendimento (gateway real)', () => {
  it('sucesso: despedida assinada antes, depois a conclusão sem pesquisa de satisfação (NEVER)', async () => {
    const m = montarReal();
    expect((await roda(m, 'concluir_atendimento', { despedida: 'Foi um prazer!' })).sucesso).toBe(true);
    expect(m.ordem).toEqual(['mensagem', 'concluir']);
    expect(m.enviar.mock.calls[0]![1].texto).toBe('*Ana:*\nFoi um prazer!');
    expect(m.concluir).toHaveBeenCalledWith(expect.anything(), 'conv-1', 'NEVER');
  });

  it('o canal recebe sempre NEVER (SAU-1: a pesquisa de satisfação saiu da v2); configuração com csat, qualquer valor, é recusada', async () => {
    const sem = montarReal({ snapshot: { configAcoes: {} } });
    expect((await roda(sem, 'concluir_atendimento', {})).sucesso).toBe(true);
    expect(sem.concluir).toHaveBeenCalledWith(expect.anything(), 'conv-1', 'NEVER');
    for (const csat of ['INTERACTION_ONLY', 'ALWAYS', 'NEVER', 'TALVEZ']) {
      const ruim = montarReal({ snapshot: { configAcoes: { concluir_atendimento: { csat } } } });
      expect((await roda(ruim, 'concluir_atendimento', {})).sucesso, csat).toBe(false);
      expect(ruim.concluir, csat).not.toHaveBeenCalled();
    }
  });

  it('despedida longa é recusada; sem despedida só conclui; simulado não chama o canal', async () => {
    const longa = montarReal();
    expect((await roda(longa, 'concluir_atendimento', { despedida: 'x'.repeat(301) })).sucesso).toBe(false);
    expect(longa.concluir).not.toHaveBeenCalled();
    const curta = montarReal();
    expect((await roda(curta, 'concluir_atendimento', {})).sucesso).toBe(true);
    expect(curta.enviar).not.toHaveBeenCalled();
    const teste = montarReal();
    expect(await roda(teste, 'concluir_atendimento', { despedida: 'oi' }, { modo: 'teste' })).toMatchObject({ sucesso: true, simulada: true });
    expect(teste.concluir).not.toHaveBeenCalled();
    expect(teste.enviar).not.toHaveBeenCalled();
  });
});

// SAU-4: o encerramento do agente é só orientação nas instruções. O sistema nunca o envia como mensagem fixa.
describe('concluir sem despedida, com encerramento configurado no agente', () => {
  it.each<Record<string, string>>([{}, { despedida: '' }, { despedida: '   ' }])('parâmetros %j: conclui e nada é enviado ao contato', async (parametros) => {
    const m = montarReal({ snapshot: { config: { identidade: { nome: 'Lia', saudacao: 'Oi!', encerramento: 'Até logo!' } } } as never });
    expect((await roda(m, 'concluir_atendimento', parametros)).sucesso).toBe(true);
    expect(m.concluir).toHaveBeenCalledTimes(1);
    expect(m.enviar).not.toHaveBeenCalled();
    expect(JSON.stringify(m.concluir.mock.calls)).not.toContain('Até logo');
  });
});

describe('atualizar_contato (gateway real)', () => {
  it('sucesso: só o que foi pedido e liberado vai ao canal, com o telefone do atendimento em curso; não encerra', async () => {
    const m = montarReal();
    const r = await roda(m, 'atualizar_contato', { nome: '  Ana   Paula ', email: 'ana@exemplo.com', etiqueta_id: 'tag-1', campo: 'plano', valor: 'premium' });
    expect(r.sucesso).toBe(true);
    expect(m.atualizarContato).toHaveBeenCalledWith(
      expect.anything(),
      'conv-1',
      '+5548999990000',
      { nome: 'Ana Paula', email: 'ana@exemplo.com', etiquetaId: 'tag-1', campo: { chave: 'plano', valor: 'Premium' } },
    );
    expect(m.enviar).not.toHaveBeenCalled();
    // Nada do que foi gravado volta ao modelo nem à auditoria.
    expect(r.detalhe).not.toMatch(/Ana|exemplo|premium/i);
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toMatch(/Ana Paula|ana@exemplo|5548999990000|Premium/);
  });

  it('campo não liberado pela configuração é recusado (anotação desligada, etiqueta e campo fora da lista, opção inválida, número inválido)', async () => {
    const casos: Array<Record<string, string>> = [
      { anotacao: 'tem cachorro' },
      { etiqueta_id: 'tag-fora' },
      { campo: 'cpf', valor: '123' },
      { campo: 'plano', valor: 'Ouro' },
      { campo: 'filhos', valor: 'dois' },
      { email: 'sem-arroba' },
      { campo: 'cidade' },
      {},
    ];
    for (const c of casos) {
      const m = montarReal();
      const r = await roda(m, 'atualizar_contato', c);
      expect(r.sucesso, JSON.stringify(c)).toBe(false);
      expect(m.atualizarContato).not.toHaveBeenCalled();
      for (const v of Object.values(c)) if (v.length > 3) expect(r.detalhe, JSON.stringify(c)).not.toContain(v);
    }
  });

  it('limites e limpeza: nome acima de 120 recusado; fórmula inicial neutralizada; controle e espaços ajustados; número normalizado', async () => {
    const longo = montarReal();
    expect((await roda(longo, 'atualizar_contato', { nome: 'n'.repeat(121) })).sucesso).toBe(false);
    expect((await roda(montarReal(), 'atualizar_contato', { campo: 'cidade', valor: 'c'.repeat(201) })).sucesso).toBe(false);
    const m = montarReal();
    await roda(m, 'atualizar_contato', { nome: '=SOMA(A1)', campo: 'filhos', valor: ' 2 ' });
    const [, , , alter] = m.atualizarContato.mock.calls[0] as unknown as [unknown, unknown, unknown, { nome: string; campo: { valor: string } }];
    expect(alter.nome.startsWith('=')).toBe(false);
    expect(alter.nome).toContain('SOMA');
    expect(alter.campo.valor).toBe('2');
    const ctrl = montarReal();
    await roda(ctrl, 'atualizar_contato', { nome: 'Ana\u0000\u0007  \t Souza' });
    expect((ctrl.atualizarContato.mock.calls[0] as unknown as unknown[])[3]).toEqual({ nome: 'Ana Souza' });
  });

  it('configuração ausente ou sem nada liberado = sem limite (nome liberado); simulação valida e não chama o canal', async () => {
    for (const configAcoes of [{}, { atualizar_contato: {} }] as Array<Record<string, Record<string, unknown>>>) {
      const m = montarReal({ snapshot: { configAcoes } });
      expect((await roda(m, 'atualizar_contato', { nome: 'Ana' })).sucesso).toBe(true);
      expect(m.atualizarContato).toHaveBeenCalledTimes(1);
    }
    const t = montarReal();
    expect(await roda(t, 'atualizar_contato', { nome: 'Ana' }, { modo: 'teste' })).toMatchObject({ sucesso: true, simulada: true });
    expect(t.atualizarContato).not.toHaveBeenCalled();
    expect((await roda(montarReal(), 'atualizar_contato', { campo: 'cpf', valor: 'x' }, { modo: 'teste' })).sucesso).toBe(false);
  });

  it('identificadores de teste sem uso: o pedido de outro agente é recusado', async () => {
    const m = montarReal();
    const r = await m.uc.executar(ctxSistema, ped('atualizar_contato', { nome: 'Ana' }, { agenteId: randomUUID() }));
    expect(r.sucesso).toBe(false);
    expect(m.atualizarContato).not.toHaveBeenCalled();
  });
});
