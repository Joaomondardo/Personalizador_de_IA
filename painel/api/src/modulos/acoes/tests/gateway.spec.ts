import { Logger } from '@nestjs/common';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ErroIndisponivel } from '../../../compartilhado/domain/erros';
import type { TravaExclusiva } from '../../../compartilhado/domain/trava-exclusiva';
import { marcarNaoConfirmada, planejarAcao, RECUSAS } from '../domain/services/planejar-acao';
import { AcoesInternasController } from '../presentation/controllers/acoes-internas.controller';
import { criarPedidoGatewaySchema, paraPedidoAcao, pedidoGatewaySchema } from '../presentation/schemas/acoes.schema';
import { ACOES_COM_EFEITO_PREVISTAS, ACOES_GATEWAY, acoesComEfeito, DEFINICOES_ACAO } from '../domain/acao';
import { avaliarTravasDaExecucao } from '../domain/services/travas-execucao';
import { ConsultasInternasUseCase } from '../../agentes/application/use-cases/consultas-internas.use-case';
import { congelarConfig } from '../../agentes/domain/services/config-versao';
import { configVazia } from '../../agentes/domain/config-padrao';
import { ConsultaSnapshotTesteImpl } from '../../teste/application/services/consulta-snapshot-teste';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { ehNaoConfirmada } from '../../execucao/domain/services/interpretar-encerramento';
import { ACAO_EFEITO, ACAO_ENCERRA_2, ACAO_LIVRE, agenteId, ctxSistema, definicoesComFalsas, montar, nomeFalsa, pedido, snapshotBase, snapshotId, tenantId } from './fakes';

// Os testes não precisam do ruído do logger do Nest.
Logger.overrideLogger(false);

describe('planejarAcao (regras puras do gateway)', () => {
  it('ação fora das habilidades do snapshot é recusada', () => {
    const r = planejarAcao(pedido({ acao: 'consultar_contato' }), snapshotBase({ habilidades: ['consultar_base'] }));
    expect(r).toEqual({ ok: false, detalhe: RECUSAS.habilidadeAusente });
  });

  it('ação liberada no snapshot gera o plano; o modelo só manda parâmetros, nunca destino', () => {
    const r = planejarAcao(pedido({ acao: 'consultar_contato', parametros: { motivo: 'qualquer' } }), snapshotBase());
    expect(r).toEqual({ ok: true, plano: { acao: 'consultar_contato' } });
  });

  it('snapshot de outro tenant, outro agente ou outro modo é recusado', () => {
    expect(planejarAcao(pedido({ acao: 'consultar_contato' }), snapshotBase({ tenantId: randomUUID() })).ok).toBe(false);
    expect(planejarAcao(pedido({ acao: 'consultar_contato' }), snapshotBase({ agenteId: randomUUID() })).ok).toBe(false);
    expect(planejarAcao(pedido({ acao: 'consultar_contato', modo: 'teste' }), snapshotBase()).ok).toBe(false);
  });

  it('transferir, concluir e atualizar contato são ações do gateway (a transferência leva tipo e id)', () => {
    const base = { tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', conversa_id: 'c' };
    expect(pedidoGatewaySchema.safeParse({ ...base, acao: 'transferir_atendimento', parametros: { tipo: 'equipe', id: 'eq-1', despedida: 'Até logo.' } }).success).toBe(true);
    expect(pedidoGatewaySchema.safeParse({ ...base, acao: 'concluir_atendimento', parametros: { despedida: 'Até logo.' } }).success).toBe(true);
    expect(pedidoGatewaySchema.safeParse({ ...base, acao: 'atualizar_contato', parametros: { nome: 'Ana' } }).success).toBe(true);
    // Parâmetro desconhecido é recusado, por exemplo `destino`.
    expect(pedidoGatewaySchema.safeParse({ ...base, acao: 'transferir_atendimento', parametros: { equipe_id: randomUUID() } }).success).toBe(false);
    expect(pedidoGatewaySchema.safeParse({ ...base, acao: 'transferir_atendimento', parametros: { destino: 'comercial' } }).success).toBe(false);
  });

  it.each(['.', '..', 'a/b', 'a\\b', '../x', 'a b', 'a\u0000b', 'a\nb', 'x'.repeat(201), ''])('o gateway recusa conversa_id inseguro (%j)', (conversaId) => {
    const base = { tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', acao: 'concluir_atendimento', parametros: {} };
    expect(pedidoGatewaySchema.safeParse({ ...base, conversa_id: conversaId }).success).toBe(false);
    expect(pedidoGatewaySchema.safeParse({ ...base, modo: 'teste', conversa_id: conversaId }).success).toBe(false);
  });

  it('o gateway aceita conversa_id comum (uuid, com ponto no meio, com contato:)', () => {
    const base = { tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', acao: 'concluir_atendimento', parametros: {} };
    for (const c of [randomUUID(), 'conv-1', 'a.b', 'contato:x']) expect(pedidoGatewaySchema.safeParse({ ...base, conversa_id: c }).success, c).toBe(true);
  });

  it('textos de recusa nunca parecem "não confirmada" (sinal reservado ao motor e à ExecucaoApi)', () => {
    for (const t of Object.values(RECUSAS)) expect(ehNaoConfirmada(t), t).toBe(false);
    expect(ehNaoConfirmada(marcarNaoConfirmada('O Uppchannel não respondeu.'))).toBe(true);
    expect(marcarNaoConfirmada('Ação não confirmada: x')).toBe('Ação não confirmada: x');
  });
});

describe('ExecutarAcaoUseCase (gateway)', () => {
  it('produção: ação com efeito chama o canal, registra action_log e audita', async () => {
    const m = montar();
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r).toEqual({ sucesso: true, simulada: false, detalhe: 'Atendimento concluído.', dados: null });
    expect(m.canal.concluir).toHaveBeenCalledWith(expect.objectContaining({ tenantId }), 'conv-1', 'NEVER');
    expect(m.registros).toHaveLength(1);
    expect(m.registros[0]).toMatchObject({ tenantId, agenteId, snapshotId, modo: 'producao', acao: ACAO_EFEITO, simulada: false, sucesso: true });
    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
  });

  it('o motivo do modelo nunca vai para o log nem para a auditoria', async () => {
    const m = montar();
    await m.uc.executar(ctxSistema, pedido({ parametros: { motivo: 'CPF 123.456.789-00 da cliente' } }));
    expect(JSON.stringify(m.registros)).not.toContain('123.456');
    expect(JSON.stringify(m.auditoria.registrar.mock.calls)).not.toContain('123.456');
  });

  it('modo teste SEM consulta registrada: recusa (sucesso=false, simulada) e registra', async () => {
    const m = montar();
    const r = await m.uc.executar(ctxSistema, pedido({ modo: 'teste' }));
    expect(r).toMatchObject({ sucesso: false, simulada: true });
    expect(m.canal.concluir).not.toHaveBeenCalled();
    expect(m.registros[0]).toMatchObject({ modo: 'teste', simulada: true, sucesso: false });
  });

  it('modo teste: simulada, não chama canal, não consulta o agentes e registra', async () => {
    const m = montar();
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste' }) });
    const r = await m.uc.executar(ctxSistema, pedido({ modo: 'teste' }));
    expect(r.sucesso).toBe(true);
    expect(r.simulada).toBe(true);
    expect(m.canal.concluir).not.toHaveBeenCalled();
    expect(m.agentes.obterSnapshotParaAcao).not.toHaveBeenCalled();
    expect(m.registros[0]).toMatchObject({ modo: 'teste', simulada: true });
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('modo teste com consulta registrada valida o snapshot de teste (habilidade) e continua simulada', async () => {
    const m = montar();
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste', habilidades: ['consultar_base'] }) });
    const r = await m.uc.executar(ctxSistema, pedido({ modo: 'teste' }));
    expect(r).toMatchObject({ sucesso: false, simulada: true, detalhe: RECUSAS.habilidadeAusente });
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste' }) });
    const ok = await m.uc.executar(ctxSistema, pedido({ modo: 'teste' }));
    expect(ok).toMatchObject({ sucesso: true, simulada: true });
        expect(m.canal.concluir).not.toHaveBeenCalled();
    m.consultaTeste.registrar({ obter: async () => null });
    expect((await m.uc.executar(ctxSistema, pedido({ modo: 'teste' }))).sucesso).toBe(false);
  });

  it('canalTipo do snapshot escolhe o canal; ausente ou desconhecido usa o canal Uppchannel', async () => {
    const m = montar();
    const obter = vi.fn(() => ({ tipo: 'simulado', acoes: m.canal }) as never);
    (m.uc as unknown as { canais: { obter: unknown } }).canais.obter = obter;
    m.agentes.obterSnapshotParaAcao.mockResolvedValueOnce(snapshotBase({ canalTipo: 'simulado' }));
    await m.uc.executar(ctxSistema, pedido());
    expect(obter).toHaveBeenLastCalledWith('simulado');
    m.agentes.obterSnapshotParaAcao.mockResolvedValueOnce(snapshotBase({ canalTipo: 'xyz' }));
    await m.uc.executar(ctxSistema, pedido({ requestId: 'outro-request-1' }));
    expect(obter).toHaveBeenLastCalledWith(CANAL_UPPCHANNEL);
  });

  it('consultar_contato em teste devolve sucesso simulado sem dados (o motor usa o contato do chat)', async () => {
    const m = montar();
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste' }) });
    const r = await m.uc.executar(ctxSistema, pedido({ modo: 'teste', acao: 'consultar_contato' }));
    expect(r).toMatchObject({ sucesso: true, simulada: true, dados: null });
  });

  it('SEC-01: sem conexão de trava a ação com efeito NÃO executa e volta como recusa clara (não como "não confirmada")', async () => {
    const trava = { executar: async () => { throw new ErroIndisponivel('ocupado', 'TRAVA_INDISPONIVEL'); }, tentar: async () => ({ obtida: false }) } as unknown as TravaExclusiva;
    const m = montar({ trava });
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r).toMatchObject({ sucesso: false, simulada: false });
    expect(r.detalhe).toContain('não foi executada');
    expect(r.detalhe).not.toContain('não confirmada');
    expect(m.canal.concluir).not.toHaveBeenCalled();
  });

  it('consultar_contato em produção devolve nome e telefone do Uppchannel', async () => {
    const r = await montar().uc.executar(ctxSistema, pedido({ acao: 'consultar_contato' }));
    expect(r).toMatchObject({ sucesso: true, simulada: false, dados: { nome: 'Ana', telefone: '+5511' } });
  });

  it('consultar_contato leva ao canal o telefone do atendimento em curso, e a falha dessa leitura vira "sem telefone" (sem erro nem log do número)', async () => {
    const m = montar();
    await m.uc.executar(ctxSistema, pedido({ acao: 'consultar_contato' }));
    expect(m.atendimento.telefoneDoContatoEmAtendimento).toHaveBeenCalledWith(expect.anything(), { agenteId, conversaId: 'conv-1' });
    expect(m.canal.consultarContato).toHaveBeenCalledWith(expect.anything(), 'conv-1', '+5548999990000');

    const falha = montar();
    falha.atendimento.telefoneDoContatoEmAtendimento.mockRejectedValueOnce(new Error('banco fora do ar'));
    const r = await falha.uc.executar(ctxSistema, pedido({ acao: 'consultar_contato' }));
    expect(falha.canal.consultarContato).toHaveBeenCalledWith(expect.anything(), 'conv-1', null);
    expect(r.sucesso).toBe(true); // o dublê do canal aceita; a recusa por falta de telefone é do adaptador real
    expect(JSON.stringify(falha.registros)).not.toContain('+5548999990000');
  });

  it('consultar_contato no canal simulado nem lê o telefone; só nome e telefone seguem ao modelo (nada de tags)', async () => {
    const demo = montar({ demo: true });
    await demo.uc.executar(ctxSistema, pedido({ acao: 'consultar_contato' }));
    expect(demo.atendimento.telefoneDoContatoEmAtendimento).not.toHaveBeenCalled();
    const m = montar();
    m.canal.consultarContato.mockResolvedValueOnce({ sucesso: true, detalhe: 'ok', dados: { nome: 'Ana', telefone: '+5511', tags: ['vip'] } });
    const r = await m.uc.executar(ctxSistema, pedido({ acao: 'consultar_contato' }));
    expect(r.dados).toEqual({ nome: 'Ana', telefone: '+5511' });
  });

  it('MODO_DEMONSTRACAO em produção: canal simulado, simulada=true, sem auditoria de ação externa', async () => {
    const m = montar({ demo: true });
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect(m.auditoria.registrar).not.toHaveBeenCalled();
  });

  it('snapshot inexistente ou de outra empresa: recusa com sucesso=false e registra', async () => {
    const m = montar({ snapshot: null });
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r).toMatchObject({ sucesso: false, detalhe: RECUSAS.snapshotInvalido });
    expect(m.canal.concluir).not.toHaveBeenCalled();
    expect(m.registros[0]).toMatchObject({ sucesso: false });
  });

  it('o módulo agentes fora do ar não vira exceção nem "sucesso"', async () => {
    const m = montar();
    m.agentes.obterSnapshotParaAcao.mockRejectedValueOnce(new Error('501'));
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r.sucesso).toBe(false);
    expect(m.canal.concluir).not.toHaveBeenCalled();
  });

  it('falha clara do canal: sucesso=false; resultado incerto: "não confirmada" e nunca sucesso falso', async () => {
    const m = montar();
    m.canal.concluir.mockResolvedValueOnce({ sucesso: false, detalhe: 'O Uppchannel recusou o pedido (HTTP 422).' });
    const clara = await m.uc.executar(ctxSistema, pedido());
    expect(clara).toMatchObject({ sucesso: false, detalhe: 'O Uppchannel recusou o pedido (HTTP 422).' });
    expect(ehNaoConfirmada(clara.detalhe)).toBe(false);

    m.canal.concluir.mockResolvedValueOnce({ sucesso: false, incerta: true, detalhe: 'O Uppchannel não respondeu a tempo.' });
    const incerta = await m.uc.executar(ctxSistema, pedido());
    expect(incerta.sucesso).toBe(false);
    expect(ehNaoConfirmada(incerta.detalhe)).toBe(true);

    m.canal.concluir.mockRejectedValueOnce(new Error('boom'));
    const explodiu = await m.uc.executar(ctxSistema, pedido());
    expect(explodiu.sucesso).toBe(false);
    expect(ehNaoConfirmada(explodiu.detalhe)).toBe(true);
    expect(m.registros.every((r) => !r.sucesso)).toBe(true);
  });

  it('idempotência: a mesma (snapshot, conversa, ação, execução) não executa duas vezes, nem em paralelo', async () => {
    const m = montar();
    const p = pedido();
    const [a, b, c] = await Promise.all([m.uc.executar(ctxSistema, p), m.uc.executar(ctxSistema, p), m.uc.executar(ctxSistema, p)]);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
    expect(m.registros).toHaveLength(1);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    await m.uc.executar(ctxSistema, p);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
    // Outra execução (outro request id) é outra chave.
    await m.uc.executar(ctxSistema, pedido());
    expect(m.canal.concluir).toHaveBeenCalledTimes(2);
  });

  it('contexto de cliente só age na própria empresa; Upp e sistema entram no tenant do pedido', async () => {
    const m = montar();
    const outro = ContextoAcesso.doJob(randomUUID(), 'j');
    expect((await m.uc.executar(outro, pedido())).sucesso).toBe(false);
    expect(m.canal.concluir).not.toHaveBeenCalled();
    expect((await m.uc.executar(ContextoAcesso.doJob(tenantId, 'j'), pedido())).sucesso).toBe(true);
    expect((await m.uc.executar(ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Upp', tenantId: randomUUID(), papel: 'UPP', requestId: 'r' }), pedido())).sucesso).toBe(true);
  });

  it('pedido sem request id ou sem conversa é recusado', async () => {
    const m = montar();
    expect((await m.uc.executar(ctxSistema, pedido({ requestId: ' ' }))).sucesso).toBe(false);
    expect((await m.uc.executar(ctxSistema, pedido({ conversaId: '' }))).sucesso).toBe(false);
  });
});

describe('schema e controller do gateway', () => {
  const corpo = { tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', conversa_id: 'c1', acao: 'consultar_contato', parametros: { motivo: 'cliente pediu' } };

  it('aceita o formato exato do contrato e converte para camelCase', () => {
    const r = pedidoGatewaySchema.parse(corpo);
    expect(paraPedidoAcao(r, 'req-1')).toEqual({ tenantId, agenteId, snapshotId, modo: 'producao', conversaId: 'c1', acao: 'consultar_contato', parametros: { motivo: 'cliente pediu' }, requestId: 'req-1' });
    expect(pedidoGatewaySchema.parse({ ...corpo, parametros: undefined }).parametros).toEqual({});
  });

  it('é estrito: equipe, destino ou campo extra invalidam o pedido (o modelo não escolhe destino)', () => {
    for (const extra of [{ equipe_id: randomUUID() }, { destino: 'problemas' }, { parametros: { motivo: 'x', equipe_id: 'y' } }]) {
      expect(pedidoGatewaySchema.safeParse({ ...corpo, ...extra }).success).toBe(false);
    }
    expect(pedidoGatewaySchema.safeParse({ ...corpo, tenant_id: 'nao-uuid' }).success).toBe(false);
    expect(pedidoGatewaySchema.safeParse({ ...corpo, acao: 'apagar_tudo' }).success).toBe(false);
    expect(pedidoGatewaySchema.safeParse({ ...corpo, modo: 'staging' }).success).toBe(false);
  });

  it('erro de validação volta como 200 com sucesso=false (sem lançar), e o corpo válido executa', async () => {
    const m = montar();
    const controller = new AcoesInternasController(m.uc);
    const ruim = await controller.acoes(ctxSistema, 'req-12345678', { modo: 'teste' });
    expect(ruim).toEqual({ sucesso: false, simulada: true, detalhe: 'O pedido de ação está incompleto ou fora do formato.', dados: null });
    const ok = await controller.acoes(ctxSistema, 'req-12345678', corpo);
    expect(ok.sucesso).toBe(true);
    expect(await controller.acoes(ctxSistema, 'req-12345678', null)).toMatchObject({ sucesso: false });
  });
});

describe('registro único de ações', () => {
  it('o enum aceito e acoesComEfeito() saem do registro (consultar_contato, as ações de atendimento e as do CRM)', () => {
    expect([...ACOES_GATEWAY]).toEqual(Object.keys(DEFINICOES_ACAO));
    const crm = ['alterar_card_crm', 'anotar_card', 'criar_card_crm', 'marcar_resultado_card'];
    const consultas = ['listar_equipes', 'listar_atendentes', 'listar_etiquetas', 'listar_paineis_crm', 'consultar_painel_crm', 'ler_atividade_agentes', 'ler_numeros_atendimento'];
    expect([...ACOES_GATEWAY].sort()).toEqual(['atualizar_contato', 'concluir_atendimento', 'consultar_contato', 'transferir_atendimento', ...crm, ...consultas].sort());
    expect([...acoesComEfeito()].sort()).toEqual(['atualizar_contato', 'concluir_atendimento', 'transferir_atendimento', ...crm].sort());
    expect(new EstrategiaAcaoFactory().acoesComEfeito()).toEqual(acoesComEfeito());
    expect(new EstrategiaAcaoFactory().metadados('inexistente')).toBeNull();
  });

  it('paridade do índice: a lista do SQL (migração mais recente que o define) é a das ações com efeito previstas', () => {
    const pasta = join(__dirname, '../../../../prisma/migrations');
    const donas = readdirSync(pasta)
      .filter((d) => /^\d{4}_/.test(d))
      .sort()
      .map((d) => join(pasta, d, 'migration.sql'))
      .filter((arquivo) => {
        try {
          return /CREATE UNIQUE INDEX "?action_logs_idempotencia"?/.test(readFileSync(arquivo, 'utf8'));
        } catch {
          return false;
        }
      });
    const sql = readFileSync(donas[donas.length - 1] as string, 'utf8')
      .split('\n')
      .filter((l) => !l.trim().startsWith('--'))
      .join('\n');
    const lista = /CREATE UNIQUE INDEX "?action_logs_idempotencia"?[^;]*?WHERE ([^;]*);/.exec(sql)?.[1] ?? '';
    const nomes = [...lista.matchAll(/'([a-z_]+)'/g)].map((m) => m[1] as string);
    expect(nomes.length).toBeGreaterThan(0);
    expect([...nomes].sort()).toEqual([...ACOES_COM_EFEITO_PREVISTAS].sort());
    for (const a of acoesComEfeito()) expect(nomes, a).toContain(a);
    expect(nomes).toEqual(expect.arrayContaining(['transferir_atendimento', 'concluir_atendimento', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card']));
  });
});

describe('esquema de parâmetros por ação', () => {
  const schema = criarPedidoGatewaySchema(definicoesComFalsas());
  const corpo = (acao: string, parametros?: unknown) => ({ tenant_id: tenantId, agente_id: agenteId, snapshot_id: snapshotId, modo: 'producao', conversa_id: 'c', acao, parametros });

  it('cada ação aceita só as chaves do próprio esquema (estrito)', () => {
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2, { destino: 'comercial' })).success).toBe(true);
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2)).success).toBe(true); // ausente vale {}
    expect(schema.parse(corpo(ACAO_ENCERRA_2)).parametros).toEqual({});
    // chave fora da lista (id real que o modelo inventou), chave de outra ação, valor fora da lista e valor não texto
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2, { equipe_id: randomUUID() })).success).toBe(false);
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2, { motivo: 'x' })).success).toBe(false);
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2, { destino: randomUUID() })).success).toBe(false);
    expect(schema.safeParse(corpo(ACAO_ENCERRA_2, { destino: 3 })).success).toBe(false);
    expect(schema.safeParse(corpo('consultar_contato', { destino: 'comercial' })).success).toBe(false);
    expect(schema.safeParse(corpo('consultar_contato', { motivo: 'ok' })).success).toBe(true);
    expect(schema.safeParse(corpo('apagar_tudo', {})).success).toBe(false);
  });

  it('o esquema de produção só conhece as ações do registro', () => {
    expect(pedidoGatewaySchema.safeParse(corpo('falsa_1', {})).success).toBe(false);
  });

  it('o use case valida os parâmetros também (chamada que não passou pelo controller)', async () => {
    const m = montar();
    const r = await m.uc.executar(ctxSistema, pedido({ acao: ACAO_ENCERRA_2, parametros: { equipe_id: 'x' } }));
    expect(r).toMatchObject({ sucesso: false, detalhe: RECUSAS.parametrosInvalidos });
    expect(m.canal.concluir).not.toHaveBeenCalled();
  });
});

const CONFIG_DESTINOS = { transferir_atendimento: { destinos: { comercial: 'eq-1' } } };

describe('travas por execução (gateway)', () => {
  const mesma = () => `req-${randomUUID().slice(0, 8)}`;
  const novaDe = (m: ReturnType<typeof montar>, requestId: string) => (acao: string, extra: Parameters<typeof pedido>[0] = {}) => m.uc.executar(ctxSistema, pedido({ acao: acao as never, requestId, ...extra }));

  it('uma chamada por ação com efeito por execução: a segunda não executa de novo e devolve o resultado da primeira', async () => {
    const m = montar();
    const id = mesma();
    const a = await novaDe(m, id)(ACAO_LIVRE);
    const b = await novaDe(m, id)(ACAO_LIVRE);
    expect(a.sucesso).toBe(true);
    expect(b).toEqual(a);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
    expect(m.registros).toHaveLength(1);
  });

  it('nada depois de um encerramento bem-sucedido: nem ação com efeito, nem consulta; recusa clara e sem "não confirmada"', async () => {
    const m = montar();
    const id = mesma();
    const exec = novaDe(m, id);
    expect((await exec(ACAO_EFEITO)).sucesso).toBe(true);
    for (const acao of [ACAO_LIVRE, ACAO_ENCERRA_2, 'consultar_contato']) {
      const r = await exec(acao);
      expect(r, acao).toMatchObject({ sucesso: false, detalhe: RECUSAS.atendimentoEncerrado });
      expect(ehNaoConfirmada(r.detalhe)).toBe(false);
    }
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
    expect(m.canal.consultarContato).not.toHaveBeenCalled();
    // Outra execução (outro request id) segue livre.
    expect((await novaDe(m, mesma())(ACAO_LIVRE)).sucesso).toBe(true);
  });

  it('o encerrador repetido devolve o resultado gravado (idempotência), sem executar nem virar recusa', async () => {
    const m = montar();
    const exec = novaDe(m, mesma());
    const a = await exec(ACAO_EFEITO);
    expect(await exec(ACAO_EFEITO)).toEqual(a);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
  });

  it('um encerrador por execução: encerrador incerto ("não confirmada") barra outro, mas não uma ação que não encerra; falha clara não barra', async () => {
    const incerto = montar();
    incerto.canal.concluir.mockResolvedValueOnce({ sucesso: false, incerta: true, detalhe: 'O Uppchannel não respondeu a tempo.' });
    const exec = novaDe(incerto, mesma());
    expect((await exec(ACAO_EFEITO)).sucesso).toBe(false);
    expect(await exec(ACAO_ENCERRA_2)).toMatchObject({ sucesso: false, detalhe: RECUSAS.encerramentoJaFeito });
    expect((await exec(ACAO_LIVRE)).sucesso).toBe(true);
    expect(incerto.canal.concluir).toHaveBeenCalledTimes(2); // a 1ª (incerta) e a livre; o 2º encerrador não chegou ao canal

    const clara = montar({ snapshot: snapshotBase({ configAcoes: CONFIG_DESTINOS }) });
    clara.canal.concluir.mockResolvedValueOnce({ sucesso: false, detalhe: 'O Uppchannel recusou o pedido (HTTP 422).' });
    const exec2 = novaDe(clara, mesma());
    expect((await exec2(ACAO_EFEITO)).sucesso).toBe(false);
    expect((await exec2(ACAO_ENCERRA_2)).sucesso).toBe(true);
  });

  it('ações pedidas ao mesmo tempo na mesma execução são serializadas: só um encerrador passa', async () => {
    const m = montar({ snapshot: snapshotBase({ configAcoes: CONFIG_DESTINOS }) });
    const exec = novaDe(m, mesma());
    const [a, b] = await Promise.all([exec(ACAO_EFEITO), exec(ACAO_ENCERRA_2)]);
    expect([a.sucesso, b.sucesso].filter(Boolean)).toHaveLength(1);
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
  });

  it('teto de 6 ações com efeito por execução; a 7ª é recusada e não chega ao canal', async () => {
    const m = montar({ falsas: 7, snapshot: snapshotBase() });
    const exec = novaDe(m, mesma());
    for (let i = 1; i <= 6; i++) expect((await exec(nomeFalsa(i))).sucesso, `falsa_${i}`).toBe(true);
    const r = await exec(nomeFalsa(7));
    expect(r).toMatchObject({ sucesso: false, detalhe: RECUSAS.tetoDeAcoes });
    expect(m.canal.concluir).toHaveBeenCalledTimes(6);
    // consulta (sem efeito) continua permitida: o teto é das ações com efeito
    expect((await exec('consultar_contato')).sucesso).toBe(true);
  });

  it('sem conseguir ler o histórico da execução a ação é recusada (nunca segue às cegas)', async () => {
    const m = montar({ repositorio: { inserir: async () => true, buscarPorChave: async () => null, listarPorRequestId: async () => { throw new Error('banco fora do ar'); }, listar: async () => ({ itens: [], proximoCursor: null }) } });
    const r = await m.uc.executar(ctxSistema, pedido());
    expect(r.sucesso).toBe(false);
    expect(m.canal.concluir).not.toHaveBeenCalled();
  });

  it('a regra pura: registros de outra conversa e de nomes desconhecidos são ignorados; recusas não carregam dado pessoal', () => {
    const meta = (a: string) => (a === 'enc' ? { comEfeito: true, encerra: true, limitePorExecucao: 1 } : null);
    const p = pedido({ acao: ACAO_LIVRE });
    const livre = { comEfeito: true, encerra: false, limitePorExecucao: 1 };
    const antes = [
      { acao: 'enc', conversaId: 'outra', sucesso: true, detalhe: '' },
      { acao: 'desconhecida', conversaId: 'conv-1', sucesso: true, detalhe: '' },
    ];
    expect(avaliarTravasDaExecucao(p, livre, antes, meta)).toBeNull();
    expect(avaliarTravasDaExecucao(p, livre, [{ acao: 'enc', conversaId: 'conv-1', sucesso: true, detalhe: '' }], meta)).toBe(RECUSAS.atendimentoEncerrado);
    for (const t of Object.values(RECUSAS)) expect(t).not.toMatch(/\+55|@|\d{6}/);
  });
});

describe('modo teste: a validação roda inteira e o canal nunca é chamado', () => {
  const config = { transferir_atendimento: { destinos: { comercial: 'eq-1' } } };

  it('a regra recebe a config do snapshot e o plano chega à simulação', async () => {
    const m = montar();
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste', configAcoes: config }) });
    const r = await m.uc.executar(ctxSistema, pedido({ modo: 'teste', acao: ACAO_ENCERRA_2, parametros: { destino: 'comercial' } }));
    expect(r).toMatchObject({ sucesso: true, simulada: true });
    expect(r.detalhe).toContain('"comercial"');
    expect(m.canal.concluir).not.toHaveBeenCalled();
    expect(m.registros[0]).toMatchObject({ modo: 'teste', simulada: true, sucesso: true });
  });

  it('sem a config da ação (ou com destino que a config não oferece) o teste recusa, como a produção', async () => {
    const m = montar();
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste' }) });
    expect(await m.uc.executar(ctxSistema, pedido({ modo: 'teste', acao: ACAO_ENCERRA_2 }))).toMatchObject({ sucesso: false, simulada: true, detalhe: RECUSAS.configuracaoInvalida });
    m.consultaTeste.registrar({ obter: async () => snapshotBase({ modo: 'teste', configAcoes: config }) });
    expect(await m.uc.executar(ctxSistema, pedido({ modo: 'teste', acao: ACAO_ENCERRA_2, parametros: { destino: 'suporte' } }))).toMatchObject({ sucesso: false, detalhe: RECUSAS.configuracaoInvalida });
    expect(await m.uc.executar(ctxSistema, pedido({ modo: 'teste', acao: ACAO_ENCERRA_2, parametros: { destino: 'qualquer-id' } }))).toMatchObject({ sucesso: false, detalhe: RECUSAS.parametrosInvalidos });
    expect(m.canal.concluir).not.toHaveBeenCalled();
  });

  it('em produção a mesma regra usa a config da versão congelada', async () => {
    const m = montar({ snapshot: snapshotBase({ configAcoes: config }) });
    const r = await m.uc.executar(ctxSistema, pedido({ acao: ACAO_ENCERRA_2, parametros: { destino: 'comercial' } }));
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(m.canal.concluir).toHaveBeenCalledTimes(1);
  });
});

describe('snapshot da ação: produção e chat de teste produzem o mesmo formato', () => {
  const acoes = { transferir_atendimento: { destinos: { comercial: 'eq-1' } }, concluir_atendimento: { x: 1 } };
  const comAcoes = (a: unknown) => {
    const c = configVazia();
    return { ...c, identidade: { nome: 'Bia', assinar: true }, habilidades: { ativas: ['consultar_base'], ...(a === undefined ? {} : { acoes: a }) } };
  };

  async function construir(config: ReturnType<typeof comAcoes>) {
    const versao = { id: snapshotId, agentId: agenteId, tenantId, execucao: { habilidades: ['consultar_base'] }, config: congelarConfig(config as never, [], { perfilId: 'p', perfilNome: 'P', rascunhoHash: 'h' }) };
    const servico = { repositorio: { obterVersaoPorId: async () => versao, obter: async () => ({ id: agenteId, canalTipo: 'uppchannel' }) } };
    const ctxT = ctxSistema.paraTenant(tenantId);
    const producao = await new ConsultasInternasUseCase(servico as never, {} as never, {} as never).snapshotParaAcao(ctxT, snapshotId, 'producao');
    const teste = await new ConsultaSnapshotTesteImpl({ obterSnapshot: async () => ({ id: snapshotId, tenantId, agenteId, config, execucao: { habilidades: ['consultar_base'] } }) } as never).obter(ctxT, snapshotId);
    return { producao, teste };
  }

  it('mesmas chaves e mesmos valores (muda só o modo e o canal, que o teste não tem)', async () => {
    const { producao, teste } = await construir(comAcoes(acoes));
    expect(producao?.configAcoes).toEqual(acoes);
    const { modo: _m1, canalTipo: _c, ...p } = producao as NonNullable<typeof producao>;
    const { modo: _m2, ...t } = teste as NonNullable<typeof teste>;
    expect(t).toEqual(p);
    expect(Object.keys(t).sort()).toEqual(Object.keys(p).sort());
    expect(producao?.modo).toBe('producao');
    expect(teste?.modo).toBe('teste');
  });

  it('sem config das ações (ausente, vazia ou torta) vale {} nos dois', async () => {
    for (const a of [undefined, {}, null, [], { transferir_atendimento: 'texto' }]) {
      const { producao, teste } = await construir(comAcoes(a));
      expect(producao?.configAcoes, JSON.stringify(a)).toEqual({});
      expect(teste?.configAcoes, JSON.stringify(a)).toEqual({});
    }
  });
});
