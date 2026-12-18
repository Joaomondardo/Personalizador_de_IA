import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { Canal, CanaisApi, ResultadoAcaoCanal } from '../../canais/application/api/canais.api';
import { EstrategiaAcaoFactory, REPETICAO_ENCERRAMENTO } from '../application/estrategias/estrategia-acao';
import type { NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { AcaoGateway, PedidoAcao, RegistroAcao } from '../domain/acao';
import { ctxSistema, pedido as pedidoBase, snapshotBase, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

/**
 * Decisão do dono (16/12/2026): se transferir ou concluir falha DEPOIS de a despedida ter saído, o painel repete a chamada em silêncio
 * (só quando é seguro), nunca reenvia a despedida, e o resultado diz ao motor que a despedida saiu para ele calar a resposta final.
 */

const DESTINOS = [{ chave: 'comercial', id: 'eq-777', nome: 'Comercial' }];
const TEXTO_DESPEDIDA = 'Vou te passar para o time, Maria!';

const OK: ResultadoAcaoCanal = { sucesso: true, detalhe: 'Atendimento transferido.' };
/** 5xx: pode ter executado. Incerta e NUNCA marcada como segura para repetir. */
const ERRO_5XX: ResultadoAcaoCanal = { sucesso: false, incerta: true, detalhe: 'Ação não confirmada: O UppChannel recusou o pedido para transferir o atendimento (HTTP 503).' };
/** Conexão recusada antes do envio: o canal marca como seguro repetir. */
const ERRO_CONEXAO: ResultadoAcaoCanal = { sucesso: false, incerta: true, repetivelComSeguranca: true, detalhe: 'Ação não confirmada: Não foi possível falar com o UppChannel para transferir o atendimento.' };
const ERRO_429: ResultadoAcaoCanal = { sucesso: false, repetivelComSeguranca: true, detalhe: 'O UppChannel pediu para aguardar (muitas chamadas) ao transferir o atendimento.' };
/** Tempo esgotado: pode ter executado. Nunca marcado como seguro. */
const TEMPO_ESGOTADO: ResultadoAcaoCanal = { sucesso: false, incerta: true, detalhe: 'Ação não confirmada: O UppChannel não respondeu a tempo ao transferir o atendimento.' };
const RECUSA_4XX: ResultadoAcaoCanal = { sucesso: false, detalhe: 'O UppChannel recusou o pedido para transferir o atendimento (HTTP 400).' };

function montar(opcoes: { transferir: ResultadoAcaoCanal[]; despedidaFalha?: boolean } = { transferir: [OK] }) {
  const registros: NovoRegistroAcao[] = [];
  const fila = [...opcoes.transferir];
  const ultimo = fila[fila.length - 1]!;
  const enviar = vi.fn(async () => (opcoes.despedidaFalha ? { sucesso: false, detalhe: 'x' } : { sucesso: true, detalhe: 'ok' }));
  const transferir = vi.fn(async (): Promise<ResultadoAcaoCanal> => fila.shift() ?? ultimo);
  const concluir = vi.fn(async (): Promise<ResultadoAcaoCanal> => fila.shift() ?? ultimo);
  const canal = { tipo: CANAL_UPPCHANNEL_GRAVADO, saida: { enviarMensagem: enviar }, acoes: { transferir, concluir } };
  const canais = {
    obter: () => canal as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const snapshot = snapshotBase({ habilidades: ['transferir_para_equipe', 'concluir_atendimento'], configAcoes: { transferir_para_equipe: { destinos: DESTINOS }, concluir_atendimento: { csat: 'ALWAYS' } }, assinatura: 'Ana' });
  const auditoria = { registrar: vi.fn(async (_ctx: unknown, _evento: Record<string, unknown>) => undefined) };
  const uc = new ExecutarAcaoUseCase(
    { obterSnapshotParaAcao: vi.fn(async () => snapshot) } as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    { telefoneDoContatoEmAtendimento: vi.fn(async () => '+5548999990000'), contatoIdEmAtendimento: vi.fn(async () => 'c-1') } as unknown as AtendimentoApi,
    auditoria as unknown as AuditoriaApi,
    {
      inserir: async (_c, r) => (registros.push(r), true),
      buscarPorChave: async () => null,
      listarPorRequestId: async (_c, tid, rid) => registros.filter((x) => x.tenantId === tid && x.requestId === rid).map((r) => ({ ...r, id: 'x', criadoEm: new Date() }) as RegistroAcao),
      listar: async () => ({ itens: [], proximoCursor: null }),
    },
    { MODO_DEMONSTRACAO: false } as Ambiente,
    new RegistroConsultaSnapshotTeste(),
    new EstrategiaAcaoFactory(),
    new TravaMemoria(),
    vinculosEmMemoria(),
  );
  return { uc, registros, enviar, transferir, concluir, auditoria };
}

const roda = (m: ReturnType<typeof montar>, acao: AcaoGateway, parametros: Record<string, string>, extra: Partial<PedidoAcao> = {}) => m.uc.executar(ctxSistema, pedidoBase({ acao, parametros, ...extra }));
const TRANSFERIR = { tipo: 'equipe', id: 'eq-777', despedida: TEXTO_DESPEDIDA };

const esperaOriginal = REPETICAO_ENCERRAMENTO.esperar;
const prazoOriginal = REPETICAO_ENCERRAMENTO.prazoMs;
const esperas = vi.fn(async (_ms: number) => undefined);
beforeEach(() => {
  esperas.mockClear();
  REPETICAO_ENCERRAMENTO.esperar = esperas;
});
afterEach(() => {
  REPETICAO_ENCERRAMENTO.esperar = esperaOriginal;
  REPETICAO_ENCERRAMENTO.prazoMs = prazoOriginal;
});

describe('encerramento que falha depois da despedida (gateway real)', () => {
  it('conexão recusada antes do envio e na segunda tentativa dá certo: UMA despedida, DUAS chamadas de transferência, resultado de sucesso e nada de falha na auditoria', async () => {
    const m = montar({ transferir: [ERRO_CONEXAO, OK] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: true, simulada: false });
    expect(r.despedidaEnviada).toBeUndefined();
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.transferir).toHaveBeenCalledTimes(2);
    expect(esperas).toHaveBeenCalledTimes(1);
    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
    expect(m.auditoria.registrar.mock.calls[0]![1]).toMatchObject({ tipo: 'acao.executada' });
    expect(m.registros).toHaveLength(1);
    expect(m.registros[0]).toMatchObject({ sucesso: true });
  });

  it('429 (o UppChannel nem tentou) também é repetido e a conclusão segue a mesma regra', async () => {
    const m = montar({ transferir: [ERRO_429, ERRO_429, OK] });
    expect((await roda(m, 'transferir_atendimento', TRANSFERIR)).sucesso).toBe(true);
    expect(m.transferir).toHaveBeenCalledTimes(3);
    expect(m.enviar).toHaveBeenCalledTimes(1);

    const c = montar({ transferir: [ERRO_429, { sucesso: true, detalhe: 'Atendimento concluído.' }] });
    expect((await roda(c, 'concluir_atendimento', { despedida: 'Até logo!' })).sucesso).toBe(true);
    expect(c.concluir).toHaveBeenCalledTimes(2);
    expect(c.enviar).toHaveBeenCalledTimes(1);
  });

  it('falha persistente: três chamadas no total, UMA despedida, `despedidaEnviada`, registro de falha e auditoria própria sem texto nem dado do contato', async () => {
    const m = montar({ transferir: [ERRO_CONEXAO] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, simulada: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(r).not.toHaveProperty('tentativas');
    expect(m.transferir).toHaveBeenCalledTimes(3);
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.registros).toHaveLength(1);
    expect(m.registros[0]).toMatchObject({ acao: 'transferir_atendimento', sucesso: false });

    expect(m.auditoria.registrar).toHaveBeenCalledTimes(1);
    const evento = m.auditoria.registrar.mock.calls[0]![1] as { tipo: string; resumo: string; mudancas: Record<string, unknown> };
    expect(evento.tipo).toBe('acao.falhou_apos_despedida');
    expect(evento.mudancas).toMatchObject({ acao: 'transferir_atendimento', sucesso: false, tentativas: 3, naoConfirmada: true, destinoChave: 'comercial' });
    const bruto = JSON.stringify(evento);
    expect(bruto).not.toContain(TEXTO_DESPEDIDA);
    expect(bruto).not.toMatch(/Maria|5548999990000|eq-777|UppChannel recusou/);
  });

  it('erro 4xx de validação NÃO é repetido, mas o contato já se despediu: segue marcado como falha após a despedida', async () => {
    const m = montar({ transferir: [RECUSA_4XX] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(m.transferir).toHaveBeenCalledTimes(1);
    expect(esperas).not.toHaveBeenCalled();
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.auditoria.registrar.mock.calls[0]![1]).toMatchObject({ tipo: 'acao.falhou_apos_despedida', mudancas: { tentativas: 1, naoConfirmada: false } });
  });

  it('tempo esgotado NÃO é repetido (pode ter transferido): uma chamada só, não confirmada, despedida marcada como enviada', async () => {
    const m = montar({ transferir: [TEMPO_ESGOTADO, OK] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.transferir).toHaveBeenCalledTimes(1);
    expect(m.enviar).toHaveBeenCalledTimes(1);
  });

  it('sem despedida (ou com a despedida que não saiu) não há nova tentativa nem marca de silêncio: vale o comportamento de sempre', async () => {
    const semTexto = montar({ transferir: [ERRO_5XX] });
    const r1 = await roda(semTexto, 'transferir_atendimento', { tipo: 'equipe', id: 'eq-777' });
    expect(r1.sucesso).toBe(false);
    expect(r1.despedidaEnviada).toBeUndefined();
    expect(semTexto.transferir).toHaveBeenCalledTimes(1);
    expect(semTexto.auditoria.registrar.mock.calls[0]![1]).toMatchObject({ tipo: 'acao.falhou' });

    const naoSaiu = montar({ transferir: [ERRO_5XX], despedidaFalha: true });
    const r2 = await roda(naoSaiu, 'transferir_atendimento', TRANSFERIR);
    expect(r2.sucesso).toBe(false);
    expect(r2.despedidaEnviada).toBeUndefined();
    expect(naoSaiu.transferir).toHaveBeenCalledTimes(1);
  });

  it('erro 5xx NÃO é repetido (pode ter executado): uma chamada só, incerta, despedida preservada', async () => {
    const m = montar({ transferir: [ERRO_5XX, OK] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.transferir).toHaveBeenCalledTimes(1);
    expect(esperas).not.toHaveBeenCalled();
    expect(m.enviar).toHaveBeenCalledTimes(1);
  });

  it('a repetição que devolve 4xx depois de uma falha vira incerta (a anterior pode ter chegado), não recusa definitiva', async () => {
    const m = montar({ transferir: [ERRO_429, RECUSA_4XX] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.transferir).toHaveBeenCalledTimes(2);
    expect(m.auditoria.registrar.mock.calls[0]![1]).toMatchObject({ mudancas: { tentativas: 2, naoConfirmada: true } });
  });

  it('exceção na chamada depois da despedida (por exemplo, o limitador de taxa numa repetição): `despedidaEnviada` preservada e resultado incerto', async () => {
    const m = montar({ transferir: [ERRO_429, OK] });
    m.transferir.mockImplementationOnce(async () => ERRO_429).mockImplementationOnce(async () => {
      throw new Error('limitador indisponível');
    });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(m.auditoria.registrar.mock.calls[0]![1]).toMatchObject({ tipo: 'acao.falhou_apos_despedida' });
  });

  it('exceção sem a despedida ter saído: segue como falha comum, sem silêncio', async () => {
    const m = montar({ transferir: [OK], despedidaFalha: true });
    m.transferir.mockImplementationOnce(async () => {
      throw new Error('limitador indisponível');
    });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r.sucesso).toBe(false);
    expect(r.despedidaEnviada).toBeUndefined();
  });

  it('prazo total respeitado: chamada que nunca responde devolve incerta com a despedida preservada dentro do prazo', async () => {
    REPETICAO_ENCERRAMENTO.prazoMs = 120;
    const m = montar({ transferir: [OK] });
    m.transferir.mockImplementationOnce(() => new Promise<ResultadoAcaoCanal>(() => undefined));
    const inicio = Date.now();
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(Date.now() - inicio).toBeLessThan(1000);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(r.detalhe).toMatch(/não confirmada/i);
    expect(m.transferir).toHaveBeenCalledTimes(1);
  });

  it('prazo total respeitado: sem tempo restante não começa nova tentativa nem espera', async () => {
    REPETICAO_ENCERRAMENTO.prazoMs = 200;
    const m = montar({ transferir: [ERRO_429, OK] });
    m.transferir.mockImplementationOnce(async () => {
      await new Promise((resolver) => setTimeout(resolver, 120));
      return ERRO_429;
    });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    // Restavam ~80 ms e a primeira espera é de 400 ms: não cabe.
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(m.transferir).toHaveBeenCalledTimes(1);
    expect(esperas).not.toHaveBeenCalled();
  });

  it('despedida que consome todo o prazo: a chamada não é feita, mas o silêncio vale se ela saiu', async () => {
    REPETICAO_ENCERRAMENTO.prazoMs = 0;
    const m = montar({ transferir: [OK] });
    const r = await roda(m, 'transferir_atendimento', TRANSFERIR);
    expect(r).toMatchObject({ sucesso: false, despedidaEnviada: true });
    expect(m.transferir).not.toHaveBeenCalled();
  });

  it('falhou_apos_despedida gera UM log de erro com empresa e agente, sem texto nem dado do contato', async () => {
    const erro = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    try {
      const m = montar({ transferir: [ERRO_5XX] });
      await roda(m, 'transferir_atendimento', TRANSFERIR);
      const chamadas = erro.mock.calls.filter((c) => String(c[0]).includes('falhou_apos_despedida'));
      expect(chamadas).toHaveLength(1);
      expect(chamadas[0]![1]).toMatchObject({ tenantId, agenteId: expect.any(String), acao: 'transferir_atendimento' });
      expect(JSON.stringify(chamadas)).not.toMatch(/Maria|5548999990000|eq-777|vou te passar/i);
    } finally {
      erro.mockRestore();
    }
  });

  it('depois da falha com despedida, concluir na mesma execução ainda é barrado quando a transferência ficou não confirmada', async () => {
    const m = montar({ transferir: [TEMPO_ESGOTADO] });
    const requestId = 'req-mesma-execucao';
    expect((await roda(m, 'transferir_atendimento', TRANSFERIR, { requestId })).sucesso).toBe(false);
    const segunda = await roda(m, 'concluir_atendimento', { despedida: 'Outra despedida' }, { requestId });
    expect(segunda.sucesso).toBe(false);
    expect(m.concluir).not.toHaveBeenCalled();
    expect(m.enviar).toHaveBeenCalledTimes(1);
  });
});
