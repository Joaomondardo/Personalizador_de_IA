import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { VersaoPublicada } from '../../agentes/application/api/agentes.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { ReceberWebhookUseCase } from '../application/use-cases/receber-webhook.use-case';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import { TetoWebhookEmpresa } from '../application/services/teto-webhook-empresa';
import { PRAZO_CONVERSA_ENCERRADA_MS } from '../domain/atendimento';
import { ConversasEncerradasMemoria, guardaEmMemoria } from './guarda-fake';

Logger.overrideLogger(false);

const HORA = 3_600_000;
const tenantA = randomUUID();
const tenantB = randomUUID();
const agenteA = randomUUID();
const agenteB = randomUUID();
const ctxDe = (t: string) => ContextoAcesso.doJob(t, randomUUID());
const chave = (agenteId: string, conversaId = 'conv-1') => ({ agenteId, canalTipo: 'uppchannel', conversaId });

describe('GuardaConversaEncerrada (24 h)', () => {
  it('ignora a conversa por 24 h, volta a atender depois e renova se encerrar de novo', async () => {
    const repo = new ConversasEncerradasMemoria();
    const { guarda } = guardaEmMemoria(repo);
    const t0 = new Date('2026-12-13T10:00:00Z');
    repo.agora = () => t0;
    await guarda.registrar(ctxDe(tenantA), chave(agenteA), 'transferido');
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA), new Date(t0.getTime() + 1 * HORA))).toBe(true);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA), new Date(t0.getTime() + PRAZO_CONVERSA_ENCERRADA_MS - 1))).toBe(true);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA), new Date(t0.getTime() + PRAZO_CONVERSA_ENCERRADA_MS + 1000))).toBe(false);
    // Reaberta e encerrada outra vez: uma linha só, com o prazo renovado.
    repo.agora = () => new Date(t0.getTime() + 30 * HORA);
    await guarda.registrar(ctxDe(tenantA), chave(agenteA), 'concluido');
    expect(repo.linhas.size).toBe(1);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA), new Date(t0.getTime() + 40 * HORA))).toBe(true);
  });

  it('isola por empresa, por agente, por canal e por conversa', async () => {
    const { guarda } = guardaEmMemoria();
    await guarda.registrar(ctxDe(tenantA), chave(agenteA), 'concluido');
    expect(await guarda.estaEncerrada(ctxDe(tenantB), chave(agenteA))).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteB))).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), { ...chave(agenteA), canalTipo: 'simulado' })).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA, 'conv-2'))).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave(agenteA))).toBe(true);
  });

  it('a limpeza apaga só o que venceu; falha do repositório nunca lança (na dúvida, atende)', async () => {
    const repo = new ConversasEncerradasMemoria();
    const { guarda } = guardaEmMemoria(repo);
    const agora = new Date('2026-12-13T10:00:00Z');
    repo.agora = () => new Date(agora.getTime() - 25 * HORA);
    await guarda.registrar(ctxDe(tenantA), chave(agenteA, 'velha'), 'transferido');
    repo.agora = () => new Date(agora.getTime() - 1 * HORA);
    await guarda.registrar(ctxDe(tenantA), chave(agenteA, 'nova'), 'transferido');
    expect(await guarda.apagarVencidas(agora)).toBe(1);
    expect([...repo.linhas.keys()].some((k) => k.endsWith('|nova'))).toBe(true);

    const quebrado = { registrar: vi.fn(async () => { throw new Error('banco fora'); }), encerradaDesde: vi.fn(async () => { throw new Error('banco fora'); }), apagarAnterioresA: vi.fn() };
    const g = new (guarda.constructor as new (r: unknown) => typeof guarda)(quebrado);
    await expect(g.registrar(ctxDe(tenantA), chave(agenteA), 'transferido')).resolves.toBeUndefined();
    expect(await g.estaEncerrada(ctxDe(tenantA), chave(agenteA))).toBe(false);
  });
});

describe('webhook de conversa encerrada pelo agente', () => {
  function montarWebhook() {
    const repo = new ConversasEncerradasMemoria();
    const { guarda } = guardaEmMemoria(repo);
    const fila = { enfileirar: vi.fn(async () => ({ id: 'job-1', duplicado: false })) };
    const auditoria = { registrar: vi.fn(async () => undefined) };
    const configTeto = { tetoPorMinutoEmpresa: vi.fn(async () => 1) };
    const teto = new TetoWebhookEmpresa(configTeto);
    const consumir = vi.spyOn(teto, 'consumir');
    const agentes = { obterAgentePorWebhook: vi.fn(async () => ({ agenteId: agenteA, tenantId: tenantA, status: 'PUBLICADO', versaoPublicadaId: 'v1', canalTipo: 'uppchannel' })) };
    const empresas = { obterTenant: vi.fn(async (_c: unknown, id: string) => ({ id, nome: 'X', ativo: true, acessoHabilitado: true })) };
    const canal = {
      entrada: {
        validar: () => ({ valido: true }),
        normalizar: () => ({ canalRef: null, conversaId: 'conv-1', contato: { id: 'x', nome: 'Ana' }, mensagem: { id: `m-${randomUUID()}`, texto: 'oi', tipo: 'texto' }, recebidoEm: new Date() }),
      },
    };
    const ctxSistema = { paraTenant: (t: string) => ({ tenantId: t }) } as unknown as ContextoAcesso;
    const uc = new ReceberWebhookUseCase(agentes as never, empresas as never, { obter: () => canal } as never, fila as never, auditoria as never, { MODO_DEMONSTRACAO: false, UPPCHANNEL_API_URL: 'https://x' } as never, teto, guarda);
    const enviar = () => uc.executar(ctxSistema, randomUUID(), { headers: {}, corpo: {}, corpoBruto: null });
    return { enviar, fila, auditoria, consumir, guarda, repo };
  }

  it('dentro das 24 h: aceita (202), não enfileira, não consome o teto da empresa e audita sem dado pessoal, uma vez por janela', async () => {
    const m = montarWebhook();
    await m.guarda.registrar({ tenantId: tenantA } as unknown as ContextoAcesso, chave(agenteA), 'concluido');
    for (let i = 0; i < 5; i++) expect(await m.enviar()).toEqual({ aceito: true, motivo: 'CONVERSA_ENCERRADA' });
    expect(m.fila.enfileirar).not.toHaveBeenCalled();
    expect(m.consumir).not.toHaveBeenCalled();
    const eventos = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).map((c) => c[1]);
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ tipo: 'atendimento.ignorado_pos_encerramento' });
    expect(JSON.stringify(eventos)).not.toMatch(/Ana|conv-1|oi/);
  });

  it('depois das 24 h a mensagem volta a ser enfileirada', async () => {
    const m = montarWebhook();
    m.repo.agora = () => new Date(Date.now() - PRAZO_CONVERSA_ENCERRADA_MS - 60_000);
    await m.guarda.registrar({ tenantId: tenantA } as unknown as ContextoAcesso, chave(agenteA), 'transferido');
    const r = await m.enviar();
    expect(r.aceito).toBe(true);
    expect(r.motivo).toBeUndefined();
    expect(m.fila.enfileirar).toHaveBeenCalledTimes(1);
  });

  it('outro agente ou outra conversa da mesma empresa segue normal', async () => {
    const m = montarWebhook();
    await m.guarda.registrar({ tenantId: tenantA } as unknown as ContextoAcesso, chave(agenteA, 'outra-conversa'), 'transferido');
    await m.guarda.registrar({ tenantId: tenantA } as unknown as ContextoAcesso, chave(agenteB), 'transferido');
    expect((await m.enviar()).motivo).toBeUndefined();
    expect(m.fila.enfileirar).toHaveBeenCalledTimes(1);
  });
});

describe('processamento: silêncio depois de encerrar e guarda da conversa', () => {
  function versao(): VersaoPublicada {
    return {
      versaoId: randomUUID(), numero: 1, agenteId: agenteA, tenantId: tenantA, hash: 'h', promptCompilado: 'p',
      execucao: { versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'm', esforco: null, formatacao: null, limite_tokens_resposta: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo' },
      config: { ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } }, problemas: { mensagem: 'Problema.' }, identidade: { nome: 'Ana', assinar: true } },
    } as unknown as VersaoPublicada;
  }
  const saida = (e: Partial<SaidaExecucao>): SaidaExecucao => ({
    status: 'ok', resposta: 'Texto final do modelo', acoes: [], fontes: [], codigoFalha: null, demonstracao: false, detalhes: null, encerramento: null,
    consumo: { modelo: 'd', tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 1 },
    ...e,
  });
  const payload = (conversaId = 'conv-1') => ({
    canalTipo: 'uppchannel', agenteId: agenteA, conversaId, contato: { id: 'ct-1', nome: 'Ana', telefone: '+5511' },
    mensagem: { id: randomUUID(), texto: 'Olá', tipo: 'texto' }, recebidoEm: new Date().toISOString(),
  });

  function montar(s: SaidaExecucao) {
    const repo = new ConversasEncerradasMemoria();
    const { guarda } = guardaEmMemoria(repo);
    const execucao = { executar: vi.fn(async () => s) };
    const agentes = { obterVersaoPublicada: vi.fn(async () => versao()), dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: '', publicoAlvo: 'x' })) };
    const enfileirados: Array<{ tipo: string; payload: Record<string, unknown> }> = [];
    const fila = { enfileirar: vi.fn(async (_c: unknown, j: { tipo: string; payload: Record<string, unknown> }) => (enfileirados.push(j), { jobId: randomUUID(), duplicado: false })) };
    const auditoria = { registrar: vi.fn(async () => undefined) };
    const falhas = { guardar: vi.fn(), concluirReprocesso: vi.fn() };
    const uc = new ProcessarMensagemUseCase(agentes as never, execucao as never, fila as never, auditoria as never, new TravaMemoria(), falhas as never, guarda, { registrar: async () => undefined } as never);
    const respostas = () => enfileirados.filter((j) => j.tipo === 'atendimento.responder_mensagem').map((j) => j.payload);
    return { uc, execucao, respostas, repo, falhas, auditoria, enfileirados };
  }

  it.each(['transferido', 'concluido'] as const)('%s com sucesso: nada é enviado depois (nem a resposta do modelo) e a conversa fica guardada', async (encerramento) => {
    const m = montar(saida({ encerramento, acoes: [{ acao: 'concluir_atendimento', sucesso: true, simulada: false, detalhe: 'ok' }] }));
    await m.uc.executar(ctxDe(tenantA), payload());
    const [resp] = m.respostas();
    expect(resp).toMatchObject({ categoria: 'encerrado', texto: null });
    expect(resp).not.toHaveProperty('partes');
    expect([...m.repo.linhas.values()].map((l) => l.motivo)).toEqual([encerramento]);
  });

  it('falha de execução DEPOIS de encerrar: silêncio, nada vai para reprocesso e a conversa fica guardada', async () => {
    const m = montar(saida({ status: 'falha', resposta: '', codigoFalha: 'tempo_esgotado', encerramento: 'transferido' }));
    await m.uc.executar(ctxDe(tenantA), payload());
    expect(m.respostas()[0]).toMatchObject({ categoria: 'encerrado', texto: null });
    expect(m.falhas.guardar).not.toHaveBeenCalled();
    expect(m.repo.linhas.size).toBe(1);
  });

  it.each([
    ['anotar_card', true, 'Anotação registrada.'],
    ['atualizar_contato', true, 'Contato atualizado.'],
    ['anotar_card', false, 'Ação não confirmada: o gateway não respondeu até o fim da execução.'],
  ] as const)('falha reprocessável DEPOIS de %s (sucesso=%s): não vai para reprocesso e audita sem dado pessoal', async (nome, sucesso, detalhe) => {
    const m = montar(saida({ status: 'falha', resposta: '', codigoFalha: 'erro_provedor', acoes: [{ acao: nome, sucesso, simulada: false, detalhe }] }));
    await m.uc.executar(ctxDe(tenantA), payload());
    expect(m.falhas.guardar).not.toHaveBeenCalled();
    const eventos = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string; mudancas: Record<string, unknown> }]>).map((c) => c[1]);
    const ev = eventos.find((e) => e.tipo === 'atendimento.falha_nao_reprocessavel');
    expect(ev?.mudancas).toMatchObject({ motivo: 'ACAO_COM_EFEITO_REALIZADA', codigoFalha: 'erro_provedor' });
    expect(JSON.stringify(ev)).not.toMatch(/Ana|\+5511|Olá/);
    // O contato ainda recebe a mensagem de problemas.
    expect(m.respostas()[0]).toMatchObject({ categoria: 'falha' });
  });

  it('falha reprocessável sem ação com efeito (ou só consulta / recusa de validação) continua indo para reprocesso', async () => {
    const m = montar(saida({ status: 'falha', resposta: '', codigoFalha: 'erro_provedor', acoes: [
      { acao: 'consultar_contato', sucesso: true, simulada: false, detalhe: 'ok' },
      { acao: 'anotar_card', sucesso: false, simulada: false, detalhe: 'O texto da anotação está vazio.' },
    ] }));
    await m.uc.executar(ctxDe(tenantA), payload());
    expect(m.falhas.guardar).toHaveBeenCalledTimes(1);
  });

  it('sem encerramento (ou não confirmado) a conversa NÃO é guardada e a resposta segue normal', async () => {
    const normal = montar(saida({}));
    await normal.uc.executar(ctxDe(tenantA), payload());
    expect(normal.respostas()[0]).toMatchObject({ categoria: 'respondido', texto: 'Texto final do modelo' });
    expect(normal.repo.linhas.size).toBe(0);
    const incerto = montar(saida({ status: 'falha', resposta: '', codigoFalha: 'erro_interno', encerramento: 'nao_confirmado' }));
    await incerto.uc.executar(ctxDe(tenantA), payload());
    expect(incerto.respostas()[0]).toMatchObject({ categoria: 'acao_nao_confirmada' });
    expect(incerto.repo.linhas.size).toBe(0);
  });

  it('mensagem já na fila de uma conversa encerrada: descartada antes do motor, sem resposta, com auditoria amostrada', async () => {
    const m = montar(saida({}));
    await m.repo.registrar(ctxDe(tenantA), chave(agenteA), 'concluido');
    await m.uc.executar(ctxDe(tenantA), payload());
    await m.uc.executar(ctxDe(tenantA), payload());
    expect(m.execucao.executar).not.toHaveBeenCalled();
    expect(m.enfileirados).toEqual([]);
    const tipos = (m.auditoria.registrar.mock.calls as unknown as Array<[unknown, { tipo: string }]>).map((c) => c[1].tipo);
    expect(tipos).toEqual(['atendimento.ignorado_pos_encerramento']);
  });

  it('outra conversa do mesmo agente segue atendendo', async () => {
    const m = montar(saida({}));
    await m.repo.registrar(ctxDe(tenantA), chave(agenteA), 'concluido');
    await m.uc.executar(ctxDe(tenantA), payload('conv-2'));
    expect(m.execucao.executar).toHaveBeenCalledTimes(1);
    expect(m.respostas()[0]).toMatchObject({ categoria: 'respondido' });
  });
});
