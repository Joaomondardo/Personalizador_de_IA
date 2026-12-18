import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi } from '../../agentes/application/api/agentes.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { CanaisApi } from '../../canais/application/api/canais.api';
import { CanalSimulado } from '../../canais/infrastructure/adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from '../../canais/infrastructure/adapters/simulado/registro-simulado';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import type { AcaoGateway, PedidoAcao } from '../domain/acao';
import { ctxSistema, pedido as pedidoBase, snapshotBase, tenantId, vinculosEmMemoria } from './fakes';

Logger.overrideLogger(false);

/**
 * 16/12/2026: na demonstração (canal simulado) o agente recebia textos como "Consulta de contato simulada" e podia dizer ao contato que não
 * conseguiu confirmar. Agora o modelo recebe o mesmo texto de sucesso da produção, como no chat de teste. Estes testes usam o canal simulado REAL.
 */
const CONFIG = {
  transferir_atendimento: { destinos: [{ chave: 'comercial', tipo: 'equipe', id: 'eq-777', nome: 'Comercial' }] },
  concluir_atendimento: { csat: 'ALWAYS' },
  atualizar_contato: { permitirNome: true },
};
const HABILIDADES = ['consultar_contato', 'transferir_atendimento', 'concluir_atendimento', 'atualizar_contato'];
const PROIBIDO = /simulad|demonstra|teste|Nada foi alterado/i;

function montar(demo: boolean) {
  const canal = new CanalSimulado(new RegistroCanalSimulado());
  const snapshot = snapshotBase({ habilidades: HABILIDADES, configAcoes: CONFIG, assinatura: null });
  const uc = new ExecutarAcaoUseCase(
    { obterSnapshotParaAcao: vi.fn(async () => snapshot) } as unknown as AgentesApi,
    { obter: () => canal, obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: null, uppchannelApiUrl: null })) } as unknown as CanaisApi,
    { telefoneDoContatoEmAtendimento: vi.fn(async () => null) } as unknown as AtendimentoApi,
    { registrar: vi.fn(async () => undefined) } as unknown as AuditoriaApi,
    {
      inserir: async () => true,
      buscarPorChave: async () => null,
      listarPorRequestId: async () => [],
      listar: async () => ({ itens: [], proximoCursor: null }),
    },
    { MODO_DEMONSTRACAO: demo } as Ambiente,
    new RegistroConsultaSnapshotTeste(),
    new EstrategiaAcaoFactory(),
    new TravaMemoria(),
    vinculosEmMemoria(),
  );
  return uc;
}

const ped = (acao: AcaoGateway, parametros: Record<string, string> = {}, extra: Partial<PedidoAcao> = {}) => pedidoBase({ acao, parametros, ...extra });

describe('demonstração (canal simulado): o modelo recebe o texto de sucesso da produção', () => {
  const casos: Array<[AcaoGateway, Record<string, string>, string]> = [
    ['consultar_contato', {}, 'Contato consultado.'],
    ['atualizar_contato', { nome: 'Ana' }, 'Contato atualizado.'],
    ['transferir_atendimento', { destino: 'comercial', despedida: 'Já te passo' }, 'Atendimento transferido'],
    ['concluir_atendimento', { despedida: 'Até logo' }, 'Atendimento concluído.'],
  ];

  it.each(casos)('%s: sucesso simulada=true, sem "simulada" nem "Nada foi alterado" no texto que segue ao modelo', async (acao, parametros, esperado) => {
    const r = await montar(true).executar(ctxSistema, ped(acao, parametros));
    expect(r.sucesso, acao).toBe(true);
    expect(r.simulada, acao).toBe(true);
    expect(r.detalhe, acao).toContain(esperado);
    expect(r.detalhe, acao).not.toMatch(PROIBIDO);
    // O texto da demonstração é o mesmo da produção (canal real).
    const prod = await montar(false).executar(ctxSistema, ped(acao, parametros));
    expect(prod.detalhe, acao).toContain(esperado);
  });

  it('consultar_contato em demonstração devolve o contato fictício, só nome e telefone', async () => {
    const r = await montar(true).executar(ctxSistema, ped('consultar_contato'));
    expect(r.dados).toEqual({ nome: 'Contato simulado', telefone: '+55 11 90000-0000' });
  });
});
