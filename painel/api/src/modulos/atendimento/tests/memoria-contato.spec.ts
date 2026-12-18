import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { VersaoPublicada } from '../../agentes/application/api/agentes.api';
import type { SaidaExecucao } from '../../execucao/application/api/execucao.api';
import { ProcessarMensagemUseCase } from '../application/use-cases/processar-mensagem.use-case';
import { guardaEmMemoria } from './guarda-fake';

const tenantId = randomUUID();
const agenteId = randomUUID();

function versao(memoria?: { modo: 'contato' }): VersaoPublicada {
  return {
    versaoId: randomUUID(), numero: 1, agenteId, tenantId, hash: 'h', promptCompilado: 'p',
    execucao: { versao_contrato: 1, provedor_id: null, provedor_tipo: 'demonstracao', modelo: 'm', esforco: null, formatacao: null, limite_tokens_resposta: null, teto_tokens: null, tempo_limite_s: 60, habilidades: [], revisoes_base: [], fuso: 'America/Sao_Paulo', ...(memoria ? { memoria } : {}) },
    config: { ia: { envio: { modo: 'imediato', atrasoSegundos: 0 } }, problemas: { mensagem: 'Problema.' } },
  } as unknown as VersaoPublicada;
}

const saida = (): SaidaExecucao => ({
  status: 'ok', resposta: 'Oi', acoes: [], fontes: [], codigoFalha: null, demonstracao: true, detalhes: null, encerramento: null,
  consumo: { modelo: 'd', tokensEntrada: 0, tokensSaida: 0, tokensEntradaCache: 0, chamadasModelo: 1, duracaoMs: 1 },
});

/** Trava em memória que anota as chaves pedidas, na ordem. */
class TravaEspia extends TravaMemoria {
  chaves: string[] = [];
  override executar<T>(chave: string, fn: () => Promise<T>): Promise<T> {
    this.chaves.push(chave);
    return super.executar(chave, fn);
  }
}

function montar(v: VersaoPublicada) {
  const execucao = { executar: vi.fn(async () => saida()) };
  const agentes = { obterVersaoPublicada: vi.fn(async () => v), dadosEmpresaParaExecucao: vi.fn(async () => ({ dados: '', publicoAlvo: 'x' })) };
  const fila = { enfileirar: vi.fn(async () => ({ jobId: randomUUID(), duplicado: false })) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const travas = new TravaEspia();
  const uc = new ProcessarMensagemUseCase(agentes as never, execucao as never, fila as never, auditoria as never, travas, { guardar: vi.fn(), concluirReprocesso: vi.fn() } as never, guardaEmMemoria().guarda, { registrar: async () => undefined } as never);
  return { uc, execucao, travas };
}

const payload = (contatoId: string, conversaId = 'conv-1', msg = randomUUID()) => ({
  canalTipo: 'simulado', agenteId, conversaId, contato: { id: contatoId, nome: 'Ana', telefone: '+5511' },
  mensagem: { id: msg, texto: 'Olá', tipo: 'texto' }, recebidoEm: new Date().toISOString(),
});
const ctx = () => ContextoAcesso.doJob(tenantId, randomUUID());

describe('memória por contato no atendimento', () => {
  it('envia o id do contato ao motor, sempre que existe', async () => {
    const { uc, execucao } = montar(versao());
    await uc.executar(ctx(), payload('ct-9'));
    expect(execucao.executar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ contatoId: 'ct-9' }));
  });

  it('não manda contatoId vazio', async () => {
    const { uc, execucao } = montar(versao());
    await uc.executar(ctx(), payload('   '));
    const entrada = (execucao.executar.mock.calls[0] as unknown as [unknown, Record<string, unknown>])[1];
    expect('contatoId' in entrada).toBe(false);
  });

  it('modo sessão: só a trava da conversa', async () => {
    const { uc, travas } = montar(versao());
    await uc.executar(ctx(), payload('ct-9', 'conv-7'));
    expect(travas.chaves).toEqual([`atendimento:${tenantId}:conv-7`]);
  });

  it('modo contato: trava da conversa e, depois, a do contato (por agente), para duas sessões do mesmo contato não rodarem juntas', async () => {
    const { uc, travas } = montar(versao({ modo: 'contato' }));
    await uc.executar(ctx(), payload('ct-9', 'conv-7'));
    expect(travas.chaves).toEqual([`atendimento:${tenantId}:conv-7`, `atendimento-contato:${tenantId}:${agenteId}:ct-9`]);
  });

  it('modo contato: duas sessões do mesmo contato nunca executam o motor ao mesmo tempo', async () => {
    const { uc, execucao } = montar(versao({ modo: 'contato' }));
    let simultaneas = 0;
    let maximo = 0;
    execucao.executar.mockImplementation(async () => {
      simultaneas++;
      maximo = Math.max(maximo, simultaneas);
      await new Promise((r) => setTimeout(r, 25));
      simultaneas--;
      return saida();
    });
    await Promise.all([uc.executar(ctx(), payload('ct-9', 'conv-A')), uc.executar(ctx(), payload('ct-9', 'conv-B'))]);
    expect(execucao.executar).toHaveBeenCalledTimes(2);
    expect(maximo).toBe(1);
  });

  it('modo sessão: sessões do mesmo contato seguem em paralelo (a memória é separada)', async () => {
    const { uc, execucao } = montar(versao());
    let simultaneas = 0;
    let maximo = 0;
    execucao.executar.mockImplementation(async () => {
      simultaneas++;
      maximo = Math.max(maximo, simultaneas);
      await new Promise((r) => setTimeout(r, 25));
      simultaneas--;
      return saida();
    });
    await Promise.all([uc.executar(ctx(), payload('ct-9', 'conv-A')), uc.executar(ctx(), payload('ct-9', 'conv-B'))]);
    expect(maximo).toBe(2);
  });

  it('modo contato sem id de contato: cai para a sessão (sem trava de contato), avisa sem dados pessoais e ainda responde', async () => {
    const { uc, execucao, travas } = montar(versao({ modo: 'contato' }));
    const aviso = vi.spyOn((uc as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    await uc.executar(ctx(), payload('  ', 'conv-7'));
    expect(travas.chaves).toEqual([`atendimento:${tenantId}:conv-7`]);
    expect(execucao.executar).toHaveBeenCalledTimes(1);
    expect(aviso).toHaveBeenCalledTimes(1);
    const texto = String(aviso.mock.calls[0]![0]);
    expect(texto).toContain(tenantId);
    expect(texto).not.toMatch(/Ana|\+5511|Olá/);
  });
});
