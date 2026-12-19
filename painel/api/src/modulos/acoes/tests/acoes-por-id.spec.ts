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

const LIMITE_TRANSFERIR = {
  transferir_para_equipe: { destinos: [{ chave: 'comercial', id: 'eq-1', nome: 'Comercial' }] },
  transferir_para_atendente: { destinos: [{ chave: 'maria', id: 'u-1', nome: 'Maria' }] },
};
/** Cada ação do CRM com o limite da SUA configuração. */
const LIMITE_CRM = {
  criar_card_crm: { painel: { id: 'p-1', nome: 'Vendas' }, etapas: [{ chave: 'novo', id: 'et-1', nome: 'Novo' }] },
  alterar_card_crm: { etapas: [{ chave: 'novo', id: 'et-1', nome: 'Novo' }] },
  marcar_resultado_card: { motivos: [{ chave: 'preco', id: 'mot-1', nome: 'Preço' }] },
};

describe('transferir_atendimento por id', () => {
  it('sem configuração: qualquer equipe ou atendente, por tipo e id; a auditoria leva só o tipo e o detalhe não repete o id', async () => {
    const m = montar();
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-2', despedida: 'Até já' });
    expect(r.sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'equipe', id: 'eq-2' });
    expect(r.detalhe).not.toMatch(/eq-2/);
    const evento = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { mudancas: Record<string, unknown> }]>)[0]![1];
    expect(evento.mudancas.destinoChave).toBe('equipe');
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toContain('eq-2');
    const m2 = montar();
    expect((await roda(m2, 'transferir_atendimento', { tipo: 'ATENDENTE', id: 'u-9' })).sucesso).toBe(true);
    expect(m2.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'atendente', id: 'u-9' });
  });

  it('id e tipo são validados antes de qualquer chamada ao canal, e a recusa não gasta a tentativa', async () => {
    const m = montar();
    const requestId = 'req-1';
    for (const p of <Array<Record<string, string>>>[{ id: 'eq-1' }, { tipo: 'robo', id: 'eq-1' }, { tipo: 'equipe' }, { tipo: 'equipe', id: '../x' }, { tipo: 'equipe', id: 'a b' }, { tipo: 'equipe', id: 'x'.repeat(101) }, { tipo: 'equipe', id: 'a/b' }]) {
      const r = await roda(m, 'transferir_atendimento', p, { requestId });
      expect(r, JSON.stringify(p)).toMatchObject({ sucesso: false, repetivel: true });
    }
    expect(m.transferir).not.toHaveBeenCalled();
    expect(m.registros).toHaveLength(0);
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' }, { requestId })).sucesso).toBe(true);
    expect(m.registros).toHaveLength(1);
  });

  it('com limite: só o id da lista, com o tipo certo; id fora do limite manda consultar a lista, sem repetir o id', async () => {
    const m = montar({ config: LIMITE_TRANSFERIR });
    const fora = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-9-inventado' });
    expect(fora).toMatchObject({ sucesso: false, repetivel: true });
    expect(fora.detalhe).toMatch(/listar_equipes/);
    expect(fora.detalhe).not.toContain('inventado');
    expect((await roda(m, 'transferir_atendimento', { tipo: 'atendente', id: 'eq-1' })).sucesso).toBe(false);
    expect(m.transferir).not.toHaveBeenCalled();
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' })).sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledWith(expect.anything(), 'conv-1', { tipo: 'equipe', id: 'eq-1' });
    const evento = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { mudancas: Record<string, unknown> }]>)[0]![1];
    expect(evento.mudancas.destinoChave).toBe('comercial');
  });

  it('modo teste: valida igual e simula sem chamar o canal', async () => {
    const m = montar();
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'qualquer' }, { modo: 'teste' });
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect(r.detalheModelo).toBe('Atendimento transferido para a equipe.');
    expect(m.transferir).not.toHaveBeenCalled();
    expect((await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'a b' }, { modo: 'teste', requestId: 'outra' })).repetivel).toBe(true);
  });
});

describe('concluir_atendimento sem configuração', () => {
  it('conclui sem pesquisa de satisfação: NEVER (SAU-1)', async () => {
    const m = montar();
    expect((await roda(m, 'concluir_atendimento', { despedida: 'Tchau' })).sucesso).toBe(true);
    expect(m.concluir).toHaveBeenCalledWith(expect.anything(), 'conv-1', 'NEVER');
    const m2 = montar({ config: { concluir_atendimento: {} } });
    await roda(m2, 'concluir_atendimento');
    expect(m2.concluir).toHaveBeenCalledWith(expect.anything(), 'conv-1', 'NEVER');
  });
});

describe('atualizar_contato sem limite e com limite', () => {
  it('sem configuração: nome, e-mail, anotação, qualquer etiqueta por id e qualquer campo (chave + valor)', async () => {
    const m = montar();
    const r = await roda(m, 'atualizar_contato', { nome: 'Ana', email: 'ana@exemplo.com', anotacao: 'Quer plano anual', etiqueta_id: 'tag-77', campo: 'cidade', valor: '=Floripa' });
    expect(r.sucesso).toBe(true);
    expect((m.atualizarContato.mock.calls[0] as unknown as unknown[])[3]).toEqual({
      nome: 'Ana',
      email: 'ana@exemplo.com',
      anotacao: 'Quer plano anual',
      etiquetaId: 'tag-77',
      campo: { chave: 'cidade', valor: "'=Floripa" },
    });
  });

  it('valida formato mesmo sem limite: e-mail, id da etiqueta, chave do campo, valor longo; nada chega ao canal e nada é gravado', async () => {
    const m = montar();
    for (const p of <Array<Record<string, string>>>[{ email: 'nao-e-email' }, { etiqueta_id: '../x' }, { campo: 'ci dade', valor: 'x' }, { campo: 'cidade' }, { valor: 'x' }, { campo: 'cidade', valor: 'x'.repeat(201) }, { etiqueta: 'vip' }, {}]) {
      expect(await roda(m, 'atualizar_contato', p), JSON.stringify(p)).toMatchObject({ sucesso: false, repetivel: true });
    }
    expect(m.atualizarContato).not.toHaveBeenCalled();
    expect(m.registros).toHaveLength(0);
  });

  it('com limite: vale a restrição inteira (flags, etiquetas por id da lista, campos da lista)', async () => {
    const config = { atualizar_contato: { permitirNome: true, etiquetas: [{ chave: 'vip', id: 'tag-1', nome: 'VIP' }], campos: [{ chave: 'cidade', nome: 'Cidade', tipo: 'texto' }] } };
    const m = montar({ config });
    expect((await roda(m, 'atualizar_contato', { email: 'a@b.co' })).repetivel).toBe(true);
    expect((await roda(m, 'atualizar_contato', { etiqueta_id: 'tag-2' })).repetivel).toBe(true);
    expect((await roda(m, 'atualizar_contato', { campo: 'cpf', valor: '1' })).repetivel).toBe(true);
    expect(m.atualizarContato).not.toHaveBeenCalled();
    expect((await roda(m, 'atualizar_contato', { nome: 'Ana', etiqueta_id: 'tag-1', campo: 'cidade', valor: 'Floripa' })).sucesso).toBe(true);
    expect((m.atualizarContato.mock.calls[0] as unknown as unknown[])[3]).toMatchObject({ etiquetaId: 'tag-1' });
    // A chave da etiqueta da configuração não é parâmetro: só o id vale.
    const porChave = montar({ config });
    expect(await roda(porChave, 'atualizar_contato', { etiqueta: 'vip' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(porChave.atualizarContato).not.toHaveBeenCalled();
  });
});

describe('CRM por id', () => {
  it('sem configuração: as quatro ações com qualquer painel, etapa e motivo; o vínculo de um card por conversa continua', async () => {
    const m = montar();
    expect((await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-7', etapa_id: 'et-9' })).sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ etapaId: 'et-9', titulo: 'Lead' }));
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' })).sucesso).toBe(true);
    expect(m.moverCard).toHaveBeenCalledWith(expect.anything(), 'card-1', 'et-2');
    expect((await roda(m, 'anotar_card', { texto: 'ok' })).sucesso).toBe(true);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-3' })).sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenCalledWith(expect.anything(), 'card-1', 'perdido', 'mot-3');
    // Já existe card: criar de novo não cria outro.
    const outra = await roda(m, 'criar_card_crm', { titulo: 'Outro', painel_id: 'p-7', etapa_id: 'et-9' }, { requestId: 'req-b' });
    expect(outra.sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledTimes(1);
  });

  it('sem configuração: painel_id e etapa_id são obrigatórios na criação; perdido exige motivo_id', async () => {
    const m = montar();
    expect((await roda(m, 'criar_card_crm', { titulo: 'Lead' })).repetivel).toBe(true);
    expect((await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-1' })).repetivel).toBe(true);
    expect(m.criarCard).not.toHaveBeenCalled();
    await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-1', etapa_id: 'et-1' }, { requestId: 'r2' });
    expect(await roda(m, 'marcar_resultado_card', { resultado: 'perdido' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
  });

  it('CARD_INEXISTENTE não gasta a tentativa: cria o card e repete a mesma ação na mesma execução', async () => {
    const m = montar();
    const requestId = 'req-x';
    const sem = await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' }, { requestId });
    expect(sem).toMatchObject({ sucesso: false, repetivel: true });
    expect(sem.detalhe).toMatch(/^CARD_INEXISTENTE:/);
    expect(m.registros).toHaveLength(0);
    await roda(m, 'criar_card_crm', { titulo: 'Lead', painel_id: 'p-1', etapa_id: 'et-1' }, { requestId });
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' }, { requestId })).sucesso).toBe(true);
  });

  it('com limite: painel, etapas e motivos restritos, cada ação pela sua configuração; sem etapa_id o card não é criado', async () => {
    const m = montar({ config: LIMITE_CRM });
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-2', etapa_id: 'et-1' })).repetivel).toBe(true);
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-9' })).repetivel).toBe(true);
    // Sem etapa informada o card NÃO cai na primeira etapa da lista.
    expect((await roda(m, 'criar_card_crm', { titulo: 'a' })).repetivel).toBe(true);
    expect(m.criarCard).not.toHaveBeenCalled();
    expect((await roda(m, 'criar_card_crm', { titulo: 'a', painel_id: 'p-1', etapa_id: 'et-1' })).sucesso).toBe(true);
    expect(m.criarCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ etapaId: 'et-1' }));
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-2' })).repetivel).toBe(true);
    expect((await roda(m, 'alterar_card_crm', { etapa_id: 'et-1' })).sucesso).toBe(true);
    expect((await roda(m, 'anotar_card', { texto: 'x' })).sucesso).toBe(true);
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-9' })).repetivel).toBe(true);
    expect(m.marcarResultadoCard).not.toHaveBeenCalled();
    expect((await roda(m, 'marcar_resultado_card', { resultado: 'perdido', motivo_id: 'mot-1' })).sucesso).toBe(true);
    expect(m.marcarResultadoCard).toHaveBeenCalledWith(expect.anything(), 'card-1', 'perdido', 'mot-1');
  });
});

const itens = (r: { dados: unknown }) => (r.dados as DadosLista).itens;

describe('consultas ao catálogo', () => {
  it('sem limite: devolve id + nome do catálogo do canal; busca ignora maiúsculas e acentos', async () => {
    const m = montar();
    const r = await roda(m, 'listar_equipes');
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(r.dados).toEqual({ itens: CATALOGO.equipes, total: 3, cortado: false });
    const b = await roda(m, 'listar_equipes', { busca: 'ATENCAO' });
    expect(b.dados).toEqual({ itens: [{ id: 'eq-3', nome: 'Atenção Premium' }], total: 1, cortado: false });
    expect(m.listarCatalogo).toHaveBeenCalledWith(expect.anything(), 'equipes');
    // O detalhe gravado e devolvido é genérico: nunca os nomes.
    expect(r.detalhe).not.toMatch(/Comercial/);
    expect(m.registros.every((x) => !/Comercial|eq-1/.test(x.detalhe))).toBe(true);
  });

  it('cada consulta só existe com a habilidade dona ligada', async () => {
    const m = montar({ habilidades: ['concluir_atendimento'] });
    for (const a of ['listar_equipes', 'listar_atendentes', 'listar_etiquetas', 'listar_paineis_crm'] as const) expect((await roda(m, a)).detalhe).toMatch(/não está liberada/);
    expect((await roda(m, 'consultar_painel_crm', { painel_id: 'p-1' })).detalhe).toMatch(/não está liberada/);
    expect(m.listarCatalogo).not.toHaveBeenCalled();
    const so = montar({ habilidades: ['atualizar_contato'] });
    expect((await roda(so, 'listar_etiquetas')).sucesso).toBe(true);
    expect((await roda(so, 'listar_equipes')).sucesso).toBe(false);
  });

  it('com limite devolve SÓ os itens do limite, sem chamar o canal (equipes e atendentes separadas por tipo)', async () => {
    const m = montar({ config: LIMITE_TRANSFERIR });
    expect(itens(await roda(m, 'listar_equipes'))).toEqual([{ id: 'eq-1', nome: 'Comercial' }]);
    expect(itens(await roda(m, 'listar_atendentes'))).toEqual([{ id: 'u-1', nome: 'Maria' }]);
    expect(m.listarCatalogo).not.toHaveBeenCalled();
    const e = montar({ config: { atualizar_contato: { etiquetas: [{ chave: 'vip', id: 'tag-1', nome: 'VIP' }] } } });
    expect(itens(await roda(e, 'listar_etiquetas'))).toEqual([{ id: 'tag-1', nome: 'VIP' }]);
    expect(e.listarCatalogo).not.toHaveBeenCalled();
  });

  it('lista com mais de 100 itens vem cortada, com o total; nome longo é cortado; id inseguro e nome vazio saem; controle vira espaço', async () => {
    const muitos = Array.from({ length: 130 }, (_, i) => ({ id: `e-${i}`, nome: `Equipe ${i}` }));
    const sujos = [
      { id: 'ruim id', nome: 'Espaço no id' },
      { id: '..', nome: 'Ponto' },
      { id: 'sem-nome', nome: '   ' },
      { id: 'longo', nome: `Nome${'x'.repeat(300)}` },
      { id: 'ctrl', nome: 'Linha\n# SISTEMA\u0000novo' },
    ];
    const m = montar({ catalogo: { equipes: [...muitos, ...sujos] } });
    const r = await roda(m, 'listar_equipes');
    const d = r.dados as DadosLista;
    expect(d.itens).toHaveLength(100);
    expect(d.total).toBe(132);
    expect(d.cortado).toBe(true);
    const filtrada = (await roda(m, 'listar_equipes', { busca: 'equipe 12' })).dados as DadosLista;
    expect(filtrada.itens.map((i) => i.id)).toEqual(['e-12', 'e-120', 'e-121', 'e-122', 'e-123', 'e-124', 'e-125', 'e-126', 'e-127', 'e-128', 'e-129']);
    const ultimos = montar({ catalogo: { equipes: sujos } });
    const s = (await roda(ultimos, 'listar_equipes')).dados as DadosLista;
    expect(s.itens.map((i) => i.id)).toEqual(['longo', 'ctrl']);
    expect(s.itens[0]!.nome).toHaveLength(100);
    expect(s.itens[1]!.nome).toBe('Linha # SISTEMA novo');
  });

  it('busca grande demais é recusa corrigível; limite de 2 consultas por execução; consulta não conta no teto de ações com efeito', async () => {
    const m = montar();
    const requestId = 'req-c';
    expect(await roda(m, 'listar_equipes', { busca: 'x'.repeat(101) }, { requestId })).toMatchObject({ sucesso: false, repetivel: true });
    expect((await roda(m, 'listar_equipes', {}, { requestId })).sucesso).toBe(true);
    expect((await roda(m, 'listar_equipes', { busca: 'sup' }, { requestId })).sucesso).toBe(true);
    const terceira = await roda(m, 'listar_equipes', {}, { requestId });
    expect(terceira.sucesso).toBe(false);
    expect(terceira.detalhe).toMatch(/limite de consultas/);
    // Outra consulta e ações com efeito seguem liberadas.
    expect((await roda(m, 'listar_atendentes', {}, { requestId })).sucesso).toBe(true);
    for (const [i, a] of (['concluir_atendimento'] as const).entries()) expect((await roda(m, a, {}, { requestId })).sucesso, String(i)).toBe(true);
  });

  it('falha do canal: erro claro, sem "não confirmada" e sem detalhe técnico', async () => {
    const m = montar({ canalFalha: true });
    const r = await roda(m, 'listar_equipes');
    expect(r).toMatchObject({ sucesso: false });
    expect(r.detalhe).not.toMatch(/não confirmada|EQUIPES_INDISPONIVEIS|tok/i);
    // Produção: o texto para a pessoa e a instrução do modelo vão separados, como no teste.
    expect(r.detalhe).toBe('A consulta não está disponível agora.');
    expect(r.detalheModelo).toMatch(/siga a conversa sem usar este dado/);
  });

  it('modo teste: as consultas vão ao mesmo catálogo da produção (sem opção de lista fictícia)', async () => {
    const m = montar();
    const r = await roda(m, 'listar_equipes', {}, { modo: 'teste' });
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect(m.listarCatalogo).toHaveBeenCalledWith(expect.anything(), 'equipes');
    expect(m.obterPainelCrm).not.toHaveBeenCalled();
    const p = await roda(m, 'consultar_painel_crm', { painel_id: 'p-1' }, { modo: 'teste' });
    expect(m.obterPainelCrm).toHaveBeenCalledWith(expect.anything(), 'p-1');
    expect(p.sucesso).toBe(true);
  });

  it('listar_paineis_crm e consultar_painel_crm: sem limite buscam no canal; com limite devolvem a configuração sem chamar o canal; painel fora do limite é recusado', async () => {
    const m = montar();
    expect(itens(await roda(m, 'listar_paineis_crm'))).toEqual([{ id: 'p-1', nome: 'Vendas' }]);
    const p = (await roda(m, 'consultar_painel_crm', { painel_id: 'p-1' })).dados as DadosPainel;
    expect(p.painel).toEqual({ id: 'p-1', nome: 'Vendas' });
    expect(p.etapas.itens.map((i) => i.id)).toEqual(['et-1', 'et-2']);
    expect(p.motivos_perda.itens.map((i) => i.id)).toEqual(['mot-1']);
    expect((await roda(m, 'consultar_painel_crm', { painel_id: 'p-1', busca: 'prop' })).dados).toMatchObject({ etapas: { itens: [{ id: 'et-2', nome: 'Proposta' }], total: 1 }, motivos_perda: { itens: [], total: 0 } });
    expect((await roda(m, 'consultar_painel_crm', { painel_id: '../x' })).repetivel).toBe(true);
    expect((await roda(m, 'consultar_painel_crm', {})).repetivel).toBe(true);

    const l = montar({ config: LIMITE_CRM });
    expect(itens(await roda(l, 'listar_paineis_crm'))).toEqual([{ id: 'p-1', nome: 'Vendas' }]);
    const pl = (await roda(l, 'consultar_painel_crm', { painel_id: 'p-1' })).dados as DadosPainel;
    expect(pl.etapas.itens).toEqual([{ id: 'et-1', nome: 'Novo' }]);
    expect(pl.motivos_perda.itens).toEqual([{ id: 'mot-1', nome: 'Preço' }]);
    expect(l.obterPainelCrm).not.toHaveBeenCalled();
    expect(l.listarCatalogo).not.toHaveBeenCalled();
    expect(await roda(l, 'consultar_painel_crm', { painel_id: 'p-2' })).toMatchObject({ sucesso: false, repetivel: true });
  });
});

describe('contexto da execução', () => {
  it('snapshot de outra empresa e habilidade ausente não são "repetíveis": ficam registrados', async () => {
    const m = montar({ habilidades: ['concluir_atendimento'] });
    const r = await roda(m, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-1' });
    expect(r).toMatchObject({ sucesso: false });
    expect(r.repetivel).toBeUndefined();
    expect(m.registros).toHaveLength(1);
    void agenteId;
    void snapshotId;
  });
});
