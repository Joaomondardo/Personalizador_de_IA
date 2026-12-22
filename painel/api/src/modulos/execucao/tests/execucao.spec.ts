import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { AcoesApi, RegistroAcao } from '../../acoes/application/api/acoes.api';
import { acoesComEfeito, ACOES_COM_EFEITO_PREVISTAS } from '../../acoes/domain/acao';
import { ErroMotor, type MotorPort } from '../application/ports/motor.port';
import type { NovoTokenAudit, TokenAuditRepositorio } from '../application/ports/token-audit-repositorio.port';
import { ExecutarAgenteUseCase } from '../application/use-cases/executar-agente.use-case';
import type { AcaoExecutada, EntradaExecucao, SaidaMotor } from '../domain/execucao';
import { NOMES_ACOES_COM_EFEITO, houveAcaoComEfeito } from '../domain/services/acao-com-efeito';
import { idRequisicaoParaMotor } from '../domain/services/id-requisicao-motor';
import { ehNaoConfirmada, interpretarEncerramento } from '../domain/services/interpretar-encerramento';
import { FOLGA_TIMEOUT_S, MotorHttpAdapter } from '../infrastructure/adapters/motor-http.adapter';

// Os testes não precisam do ruído do logger do Nest.
Logger.overrideLogger(false);

const acao = (nome: string, sucesso: boolean, detalhe = '', simulada = false): AcaoExecutada => ({ acao: nome, sucesso, simulada, detalhe });

// Textos verbatim do motor (motor/application/ferramentas.py e motor/infrastructure/gateway_http.py).
const NAO_CONFIRMADA_FERRAMENTAS = 'Ação não confirmada: o gateway não respondeu até o fim da execução.';
const NAO_CONFIRMADA_GATEWAY_SEM_RESPOSTA = 'O gateway de ações não respondeu; a ação não foi confirmada.';
const NAO_CONFIRMADA_GATEWAY_RECUSADO = 'O gateway de ações devolveu erro; a ação não foi confirmada.';
const NAO_CONFIRMADA_GATEWAY_INVALIDA = 'O gateway de ações devolveu uma resposta inválida; a ação não foi confirmada.';

describe('interpretarEncerramento (resultado do motor para o atendimento)', () => {
  it('transferência com sucesso: transferido', () => {
    expect(interpretarEncerramento([acao('consultar_contato', true), acao('transferir_atendimento', true, 'ok')])).toBe('transferido');
  });

  it('conclusão com sucesso: concluido', () => {
    expect(interpretarEncerramento([acao('concluir_atendimento', true)])).toBe('concluido');
  });

  it.each([NAO_CONFIRMADA_FERRAMENTAS, NAO_CONFIRMADA_GATEWAY_SEM_RESPOSTA, NAO_CONFIRMADA_GATEWAY_RECUSADO, NAO_CONFIRMADA_GATEWAY_INVALIDA])(
    'ação de encerramento sem sucesso e "não confirmada" (%s): nao_confirmado',
    (detalhe) => {
      expect(ehNaoConfirmada(detalhe)).toBe(true);
      expect(interpretarEncerramento([acao('transferir_atendimento', false, detalhe)])).toBe('nao_confirmado');
      expect(interpretarEncerramento([acao('concluir_atendimento', false, detalhe)])).toBe('nao_confirmado');
    },
  );

  it('recusa clara do gateway não encerra nada (null): o atendimento pode decidir de novo', () => {
    expect(interpretarEncerramento([acao('transferir_atendimento', false, 'Esta ação não está liberada para este agente.')])).toBeNull();
  });

  it('consultar_contato não confirmada não é encerramento; sem ações é null', () => {
    expect(interpretarEncerramento([acao('consultar_contato', false, NAO_CONFIRMADA_FERRAMENTAS)])).toBeNull();
    expect(interpretarEncerramento([])).toBeNull();
  });

  it('encerramento que falhou DEPOIS da despedida: falhou_apos_despedida, com prioridade sobre nao_confirmado e abaixo do sucesso', () => {
    const apos = (nome: string, detalhe = 'Ação não confirmada: tempo.'): AcaoExecutada => ({ ...acao(nome, false, detalhe), despedidaEnviada: true });
    expect(interpretarEncerramento([apos('transferir_atendimento')])).toBe('falhou_apos_despedida');
    expect(interpretarEncerramento([apos('concluir_atendimento', 'O Uppchannel recusou o pedido (HTTP 400).')])).toBe('falhou_apos_despedida');
    expect(interpretarEncerramento([acao('transferir_atendimento', false, NAO_CONFIRMADA_FERRAMENTAS), apos('concluir_atendimento')])).toBe('falhou_apos_despedida');
    expect(interpretarEncerramento([apos('transferir_atendimento'), acao('concluir_atendimento', true)])).toBe('concluido');
    // A marca só vale em ação de encerramento.
    expect(interpretarEncerramento([apos('atualizar_contato')])).toBeNull();
  });

  it('prioridade: transferido > concluido > nao_confirmado', () => {
    expect(interpretarEncerramento([acao('concluir_atendimento', true), acao('transferir_atendimento', true)])).toBe('transferido');
    expect(interpretarEncerramento([acao('transferir_atendimento', false, NAO_CONFIRMADA_FERRAMENTAS), acao('concluir_atendimento', true)])).toBe('concluido');
  });

  it('detalhes de sucesso ou de recusa do próprio gateway nunca parecem "não confirmada"', () => {
    for (const d of ['Atendimento transferido para a equipe.', 'O Uppchannel recusou o pedido para transferir o atendimento (HTTP 400).', 'A equipe de destino não está disponível (inativa ou de outra empresa).']) {
      expect(ehNaoConfirmada(d), d).toBe(false);
    }
  });
});

describe('idRequisicaoParaMotor', () => {
  it('sempre cabe no formato aceito pelo middleware (8 a 64 de [A-Za-z0-9._-]) e é único por execução', () => {
    const a = idRequisicaoParaMotor('job:123e4567-e89b-12d3-a456-426614174000');
    const b = idRequisicaoParaMotor('job:123e4567-e89b-12d3-a456-426614174000');
    expect(a).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(a).not.toBe(b);
    expect(idRequisicaoParaMotor('')).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(idRequisicaoParaMotor('x'.repeat(200))).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
  });
});

const entrada = (): EntradaExecucao => ({
  tenantId: randomUUID(),
  agenteId: randomUUID(),
  snapshotId: randomUUID(),
  modo: 'producao',
  conversaId: 'conv-1',
  mensagem: 'Texto secreto da mensagem',
  contato: { nome: 'Fulana', telefone: '+5511999990000' },
  tempoLimiteS: 60,
});

const respostaMotor = {
  status: 'ok',
  resposta: 'Olá!',
  acoes: [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'ok' }],
  fontes: [{ tipo: 'faq', nome: 'Qual o prazo?', revisao: 2 }],
  consumo: { modelo: 'gpt-x', tokens_entrada: 10, tokens_saida: 5, tokens_entrada_cache: 0, chamadas_modelo: 2, duracao_ms: 321 },
  codigo_falha: null,
  demonstracao: false,
  detalhes: null,
};

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

describe('MotorHttpAdapter (sem rede: fetch de dublê)', () => {
  const config = { url: 'http://motor.interno:8100/', token: 'token-do-motor' };

  it('envia o contrato (snake_case, Bearer, X-Request-Id), timeout de tempo_limite_s + 5 s e converte a resposta', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    const sinais: AbortSignal[] = [];
    const espiao = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      const c = new AbortController();
      sinais.push(c.signal);
      (c.signal as unknown as { ms: number }).ms = ms;
      return c.signal;
    });
    const e = entrada();
    const saida = await new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch).executar({ ...e, agora: '2026-12-10T10:00:00Z' }, 'req-12345678.abc');
    espiao.mockRestore();

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://motor.interno:8100/v1/executar');
    expect(init.method).toBe('POST');
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer token-do-motor');
    expect(h['X-Request-Id']).toBe('req-12345678.abc');
    expect(JSON.parse(init.body as string)).toEqual({
      tenant_id: e.tenantId, agente_id: e.agenteId, snapshot_id: e.snapshotId, modo: 'producao', conversa_id: 'conv-1',
      mensagem: e.mensagem, contato: e.contato, agora: '2026-12-10T10:00:00Z',
    });
    expect((sinais[0] as unknown as { ms: number }).ms).toBe((60 + FOLGA_TIMEOUT_S) * 1000);
    expect(saida).toMatchObject({ status: 'ok', resposta: 'Olá!', codigoFalha: null, demonstracao: false, detalhes: null });
    // Motor antigo (sem `tokens_entrada_cache`): vale 0.
    expect(saida.consumo).toEqual({ modelo: 'gpt-x', tokensEntrada: 10, tokensSaida: 5, tokensEntradaCache: 0, chamadasModelo: 2, duracaoMs: 321 });
  });

  it('tokens de entrada lidos do cache do provedor: campo opcional do motor novo (`tokens_entrada_cache`), 0 se ausente, recusa valor inválido', async () => {
    const com = (cache: unknown) => new MotorHttpAdapter(config, (async () => json({ ...respostaMotor, consumo: { ...respostaMotor.consumo, tokens_entrada_cache: cache } })) as unknown as typeof fetch);
    expect((await com(8).executar(entrada(), 'req-12345678')).consumo).toMatchObject({ tokensEntrada: 10, tokensEntradaCache: 8 });
    expect((await com(0).executar(entrada(), 'req-12345678')).consumo.tokensEntradaCache).toBe(0);
    await expect(com(-1).executar(entrada(), 'req-12345678')).rejects.toBeInstanceOf(ErroMotor);
    await expect(com('muito').executar(entrada(), 'req-12345678')).rejects.toBeInstanceOf(ErroMotor);
  });

  it('sem `agora` o campo nem é enviado', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    await new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch).executar(entrada(), 'req-12345678');
    expect(JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).not.toHaveProperty('agora');
  });

  it('P3: os dados atuais da empresa vão no corpo como `empresa` (snake_case); sem eles o campo nem é enviado', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    const adaptador = new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch);
    await adaptador.executar({ ...entrada(), empresa: { dados: 'Dados da empresa:\nX', publicoAlvo: 'Contatos.' } }, 'req-12345678');
    await adaptador.executar(entrada(), 'req-12345678');
    const corpo = (i: number) => JSON.parse((fetchFn.mock.calls[i] as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>;
    expect(corpo(0).empresa).toEqual({ dados: 'Dados da empresa:\nX', publico_alvo: 'Contatos.' });
    expect(corpo(1)).not.toHaveProperty('empresa');
  });

  it('SAU-4: o nome da empresa vai em `empresa.nome` quando existe (sem ele, o campo nem é enviado)', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    const adaptador = new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch);
    const corpo = (i: number) => JSON.parse((fetchFn.mock.calls[i] as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>;
    await adaptador.executar({ ...entrada(), empresa: { dados: 'D', publicoAlvo: 'P', nome: 'Loja Alfa' } }, 'req-12345678');
    await adaptador.executar({ ...entrada(), empresa: { dados: 'D', publicoAlvo: 'P' } }, 'req-12345678');
    expect(corpo(0).empresa).toEqual({ dados: 'D', publico_alvo: 'P', nome: 'Loja Alfa' });
    expect(corpo(1).empresa).toEqual({ dados: 'D', publico_alvo: 'P' });
  });

  it('Frente H: o fuso da empresa vai em `empresa.fuso` quando existe (sem ele, o campo nem é enviado)', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    await new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch).executar(
      { ...entrada(), empresa: { dados: 'D', publicoAlvo: 'P', fuso: 'America/Sao_Paulo' } },
      'req-12345678',
    );
    const corpo = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>;
    expect(corpo.empresa).toEqual({ dados: 'D', publico_alvo: 'P', fuso: 'America/Sao_Paulo' });
  });

  it('memória por contato: o id do contato vai no corpo como `contato_id`; sem id (ou vazio) o campo nem é enviado', async () => {
    const fetchFn = vi.fn(async () => json(respostaMotor));
    const adaptador = new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch);
    await adaptador.executar({ ...entrada(), contatoId: 'ct-123' }, 'req-12345678');
    await adaptador.executar({ ...entrada(), contatoId: '  ' }, 'req-12345678');
    await adaptador.executar(entrada(), 'req-12345678');
    const corpo = (i: number) => JSON.parse((fetchFn.mock.calls[i] as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>;
    expect(corpo(0).contato_id).toBe('ct-123');
    expect(corpo(1)).not.toHaveProperty('contato_id');
    expect(corpo(2)).not.toHaveProperty('contato_id');
  });

  it.each([
    ['401', () => new Response('{}', { status: 401 })],
    ['422', () => new Response('{}', { status: 422 })],
    ['500', () => new Response('erro', { status: 500 })],
    ['corpo que não é JSON', () => new Response('<html>', { status: 200 })],
    ['resposta fora do contrato (campo faltando)', () => json({ status: 'ok', resposta: 'x' })],
    ['status inválido', () => json({ ...respostaMotor, status: 'talvez' })],
    ['falha sem codigo_falha', () => json({ ...respostaMotor, status: 'falha', codigo_falha: null })],
    ['código de falha inventado', () => json({ ...respostaMotor, status: 'falha', codigo_falha: 'explodiu' })],
  ])('%s: lança ErroMotor (e faz uma única chamada)', async (_nome, resposta) => {
    const fetchFn = vi.fn(async () => resposta());
    await expect(new MotorHttpAdapter(config, fetchFn as unknown as typeof fetch).executar(entrada(), 'req-12345678')).rejects.toBeInstanceOf(ErroMotor);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('motor fora do ar e timeout viram ErroMotor classificado', async () => {
    const fora = new MotorHttpAdapter(config, (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    await expect(fora.executar(entrada(), 'req-12345678')).rejects.toMatchObject({ motivo: 'INDISPONIVEL' });
    const lento = new MotorHttpAdapter(config, (async () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); }) as unknown as typeof fetch);
    await expect(lento.executar(entrada(), 'req-12345678')).rejects.toMatchObject({ motivo: 'TEMPO_ESGOTADO' });
  });

  it('formatação: lê `mensagens` e `formatacao` válidas; sem os campos a resposta não cai (plano B)', async () => {
    const adaptador = (corpo: unknown) => new MotorHttpAdapter(config, (async () => json(corpo)) as unknown as typeof fetch);
    const semCampos = await adaptador(respostaMotor).executar(entrada(), 'req-12345678');
    expect(semCampos.mensagens).toBeNull();
    expect(semCampos.formatacao).toBeNull();

    const aplicada = await adaptador({
      ...respostaMotor,
      mensagens: [{ tipo: 'texto', texto: 'Oi!' }, { tipo: 'texto', texto: 'Tudo bem?' }],
      formatacao: { status: 'aplicada', motivo: null },
    }).executar(entrada(), 'req-12345678');
    expect(aplicada.mensagens).toEqual(['Oi!', 'Tudo bem?']);
    expect(aplicada.formatacao).toEqual({ status: 'aplicada', motivo: null });

    const falhou = await adaptador({ ...respostaMotor, formatacao: { status: 'falhou', motivo: 'tempo_esgotado' } }).executar(entrada(), 'req-12345678');
    expect(falhou.mensagens).toBeNull();
    expect(falhou.formatacao).toEqual({ status: 'falhou', motivo: 'tempo_esgotado' });
  });

  it.each([
    ['mais de 6 mensagens', Array.from({ length: 7 }, () => ({ tipo: 'texto', texto: 'a' }))],
    ['lista vazia', []],
    ['texto vazio', [{ tipo: 'texto', texto: '  ' }]],
    ['texto acima de 4000', [{ tipo: 'texto', texto: 'x'.repeat(4001) }]],
    ['tipo desconhecido', [{ tipo: 'imagem', texto: 'a' }]],
    ['não é lista', 'texto solto'],
  ])('formatação: mensagens fora dos limites (%s) são descartadas e a resposta inteira vale (plano B)', async (_nome, mensagens) => {
    const saida = await new MotorHttpAdapter(config, (async () => json({ ...respostaMotor, mensagens, formatacao: { status: 'aplicada', motivo: null } })) as unknown as typeof fetch).executar(entrada(), 'req-12345678');
    expect(saida.status).toBe('ok');
    expect(saida.resposta).toBe('Olá!');
    expect(saida.mensagens).toBeNull();
    expect(saida.formatacao).toEqual({ status: 'falhou', motivo: 'mensagens_invalidas' });
  });

  it('formatação: mensagens sem status `aplicada` não são usadas', async () => {
    const saida = await new MotorHttpAdapter(config, (async () => json({ ...respostaMotor, mensagens: [{ tipo: 'texto', texto: 'a' }], formatacao: { status: 'falhou', motivo: 'x' } })) as unknown as typeof fetch).executar(entrada(), 'req-12345678');
    expect(saida.mensagens).toBeNull();
  });

  it('formatação: com formatador o timeout soma o prazo do formatador (+10 s)', async () => {
    const sinais: number[] = [];
    const espiao = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      sinais.push(ms);
      return new AbortController().signal;
    });
    const adaptador = new MotorHttpAdapter(config, (async () => json(respostaMotor)) as unknown as typeof fetch);
    await adaptador.executar({ ...entrada(), comFormatador: true }, 'req-12345678');
    await adaptador.executar(entrada(), 'req-12345678');
    espiao.mockRestore();
    expect(sinais).toEqual([(60 + FOLGA_TIMEOUT_S + 10) * 1000, (60 + FOLGA_TIMEOUT_S) * 1000]);
  });

  it('saude: ok, motor fora do ar e resposta estranha, sem lançar', async () => {
    expect(await new MotorHttpAdapter(config, (async () => json({ status: 'ok', modo: 'demonstracao' })) as unknown as typeof fetch).saude()).toEqual({ disponivel: true, modo: 'demonstracao', detalhe: 'O motor está respondendo.' });
    expect((await new MotorHttpAdapter(config, (async () => { throw new TypeError('x'); }) as unknown as typeof fetch).saude()).disponivel).toBe(false);
    expect((await new MotorHttpAdapter(config, (async () => json({ nada: 1 })) as unknown as typeof fetch).saude()).disponivel).toBe(false);
  });
});

describe('ExecutarAgenteUseCase', () => {
  const ctxPara = (tenantId: string) => ContextoAcesso.doJob(tenantId, 'abc123');

  const semAcoes = { acoesDaExecucao: async () => [] } as unknown as AcoesApi;

  function montar(motor: Partial<MotorPort>, registradas: Array<Partial<RegistroAcao>> = []) {
    const gravados: Array<{ ctxTenant: string | null; r: NovoTokenAudit }> = [];
    const repo: TokenAuditRepositorio = { registrar: async (ctx, r) => void gravados.push({ ctxTenant: ctx.tenantId, r }), contarTesteDeBaseHoje: async () => 0 };
    const consultas: string[] = [];
    const acoes = { acoesDaExecucao: async (_c: unknown, _t: string, rid: string) => { consultas.push(rid); return registradas; } } as unknown as AcoesApi;
    const uc = new ExecutarAgenteUseCase({ executar: vi.fn(), saude: vi.fn(), consultarBase: vi.fn(), ...motor } as MotorPort, repo, acoes);
    return { uc, gravados, consultas };
  }

  const saidaOk: SaidaMotor = {
    status: 'ok', resposta: 'oi', acoes: [acao('concluir_atendimento', true)], fontes: [],
    consumo: { modelo: 'm', tokensEntrada: 7, tokensSaida: 3, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 50 }, codigoFalha: null, demonstracao: false, detalhes: null,
  };

  it('devolve o resultado do motor com `encerramento` e grava o consumo (sem texto) com o request id enviado ao motor', async () => {
    const e = entrada();
    let idEnviado = '';
    const { uc, gravados } = montar({ executar: async (_e, id) => { idEnviado = id; return saidaOk; } });
    const r = await uc.executar(ctxPara(e.tenantId), e);
    expect(r.encerramento).toBe('concluido');
    expect(r.resposta).toBe('oi');
    expect(idEnviado).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    // O rastro do atendimento liga a token_audits e action_logs por este mesmo id.
    expect(r.requestId).toBe(idEnviado);
    expect(gravados).toHaveLength(1);
    expect(gravados[0]!.r).toMatchObject({ tenantId: e.tenantId, agenteId: e.agenteId, snapshotId: e.snapshotId, modo: 'producao', modelo: 'm', tokensEntrada: 7, tokensSaida: 3, chamadasModelo: 1, duracaoMs: 50, status: 'ok', codigoFalha: null, requestId: idEnviado });
    expect(JSON.stringify(gravados[0]!.r)).not.toContain(e.mensagem);
  });

  it('grava os tokens de entrada lidos do cache junto do consumo', async () => {
    const e = entrada();
    const comCache: SaidaMotor = { ...saidaOk, consumo: { ...saidaOk.consumo, tokensEntrada: 2000, tokensEntradaCache: 1536 } };
    const novo = montar({ executar: async () => comCache });
    await novo.uc.executar(ctxPara(e.tenantId), e);
    expect(novo.gravados[0]!.r).toMatchObject({ tokensEntrada: 2000, tokensEntradaCache: 1536 });
    const semCache = montar({ executar: async () => saidaOk });
    await semCache.uc.executar(ctxPara(e.tenantId), e);
    expect(semCache.gravados[0]!.r.tokensEntradaCache).toBe(0);
  });

  it('motor fora do ar: erro_interno sem exceção, uma única chamada e consumo registrado como falha', async () => {
    const executar = vi.fn(async () => { throw new ErroMotor('INDISPONIVEL', 'fora'); });
    const e = entrada();
    const { uc, gravados } = montar({ executar });
    const r = await uc.executar(ctxPara(e.tenantId), e);
    expect(executar).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno', resposta: '', acoes: [], encerramento: null });
    expect(gravados[0]!.r).toMatchObject({ status: 'falha', codigoFalha: 'erro_interno', modelo: 'indisponivel' });
  });

  it('erro inesperado do adaptador também vira erro_interno', async () => {
    const e = entrada();
    const { uc } = montar({ executar: async () => { throw new Error('boom'); } });
    expect((await uc.executar(ctxPara(e.tenantId), e)).codigoFalha).toBe('erro_interno');
  });

  it('contexto de outra empresa: erro_interno e o motor nem é chamado', async () => {
    const executar = vi.fn(async () => saidaOk);
    const { uc, gravados } = montar({ executar });
    const r = await uc.executar(ctxPara(randomUUID()), entrada());
    expect(r.codigoFalha).toBe('erro_interno');
    expect(executar).not.toHaveBeenCalled();
    // Nada é gravado: nem na empresa do contexto nem na do pedido.
    expect(gravados).toHaveLength(0);
  });

  it('falha ao gravar o consumo não perde a resposta', async () => {
    const e = entrada();
    const uc = new ExecutarAgenteUseCase({ executar: async () => saidaOk, saude: vi.fn(), consultarBase: vi.fn() } as MotorPort, { registrar: async () => { throw new Error('banco fora'); }, contarTesteDeBaseHoje: async () => 0 }, semAcoes);
    expect((await uc.executar(ctxPara(e.tenantId), e)).resposta).toBe('oi');
  });

  it('ação não confirmada vira encerramento nao_confirmado', async () => {
    const e = entrada();
    const { uc } = montar({ executar: async () => ({ ...saidaOk, status: 'falha', codigoFalha: 'tempo_esgotado', acoes: [acao('transferir_atendimento', false, NAO_CONFIRMADA_FERRAMENTAS)] }) });
    const r = await uc.executar(ctxPara(e.tenantId), e);
    expect(r.encerramento).toBe('nao_confirmado');
    expect(r.codigoFalha).toBe('tempo_esgotado');
  });

  describe('motor falhou depois de o gateway agir (action_logs da mesma execução)', () => {
    const falhaVazia = async (): Promise<SaidaMotor> => { throw new ErroMotor('TEMPO_ESGOTADO', 'timeout'); };

    it('transferência registrada com sucesso: encerramento transferido, com a ação recuperada', async () => {
      const e = entrada();
      const { uc, consultas } = montar({ executar: falhaVazia }, [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'Atendimento transferido.' }]);
      const r = await uc.executar(ctxPara(e.tenantId), e);
      expect(r.codigoFalha).toBe('erro_interno');
      expect(r.encerramento).toBe('transferido');
      expect(r.acoes).toEqual([{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'Atendimento transferido.' }]);
      expect(consultas).toHaveLength(1);
      expect(consultas[0]).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    });

    it('ação de encerramento registrada sem confirmação: nao_confirmado; só conclusão ok: concluido', async () => {
      const e = entrada();
      const a = montar({ executar: falhaVazia }, [{ acao: 'concluir_atendimento', sucesso: false, simulada: false, detalhe: 'Ação não confirmada: O Uppchannel está fora.' }]);
      expect((await a.uc.executar(ctxPara(e.tenantId), e)).encerramento).toBe('nao_confirmado');
      const b = montar({ executar: falhaVazia }, [{ acao: 'concluir_atendimento', sucesso: true, simulada: false, detalhe: 'ok' }]);
      expect((await b.uc.executar(ctxPara(e.tenantId), e)).encerramento).toBe('concluido');
    });

    it('nada registrado: null; motor ok não consulta; falha na consulta não quebra', async () => {
      const e = entrada();
      const a = montar({ executar: falhaVazia });
      expect((await a.uc.executar(ctxPara(e.tenantId), e)).encerramento).toBeNull();
      const b = montar({ executar: async () => saidaOk });
      await b.uc.executar(ctxPara(e.tenantId), e);
      expect(b.consultas).toHaveLength(0);
      const uc = new ExecutarAgenteUseCase({ executar: falhaVazia, saude: vi.fn(), consultarBase: vi.fn() } as MotorPort, { registrar: async () => undefined, contarTesteDeBaseHoje: async () => 0 }, { acoesDaExecucao: async () => { throw new Error('banco'); } } as unknown as AcoesApi);
      expect((await uc.executar(ctxPara(e.tenantId), e)).encerramento).toBeNull();
    });

    it('contexto de outra empresa não consulta nada', async () => {
      const m = montar({ executar: falhaVazia }, [{ acao: 'transferir_atendimento', sucesso: true, simulada: false, detalhe: 'x' }]);
      const r = await m.uc.executar(ctxPara(randomUUID()), entrada());
      expect(r.encerramento).toBeNull();
      expect(m.consultas).toHaveLength(0);
    });
  });
});

describe('houveAcaoComEfeito (a execução já mexeu no mundo?)', () => {
  it('a lista local confere com a do módulo de ações (previstas e implementadas)', () => {
    expect([...NOMES_ACOES_COM_EFEITO].sort()).toEqual([...ACOES_COM_EFEITO_PREVISTAS].sort());
    expect([...NOMES_ACOES_COM_EFEITO].sort()).toEqual([...acoesComEfeito()].sort());
  });

  it('ação com efeito bem-sucedida: sim; para cada ação com efeito', () => {
    for (const nome of NOMES_ACOES_COM_EFEITO) expect(houveAcaoComEfeito([acao(nome, true, 'ok')])).toBe(true);
  });

  it('"não confirmada" numa ação com efeito: sim (pode ter acontecido)', () => {
    expect(houveAcaoComEfeito([acao('anotar_card', false, NAO_CONFIRMADA_FERRAMENTAS)])).toBe(true);
    // Falha depois da despedida: repetir a execução do zero mandaria a despedida de novo.
    expect(houveAcaoComEfeito([{ ...acao('transferir_atendimento', false, 'O Uppchannel recusou o pedido (HTTP 400).'), despedidaEnviada: true }])).toBe(true);
  });

  it('só consulta, recusa clara, simulada ou nada: não', () => {
    expect(houveAcaoComEfeito([])).toBe(false);
    expect(houveAcaoComEfeito([acao('consultar_contato', true, 'ok')])).toBe(false);
    expect(houveAcaoComEfeito([acao('anotar_card', false, 'Texto vazio.')])).toBe(false);
    expect(houveAcaoComEfeito([acao('anotar_card', true, 'ok', true)])).toBe(false);
  });
});
