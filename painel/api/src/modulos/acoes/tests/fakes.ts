import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { vi } from 'vitest';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { TravaExclusiva } from '../../../compartilhado/domain/trava-exclusiva';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import type { AgentesApi, SnapshotAcao } from '../../agentes/application/api/agentes.api';
import type { AuditoriaApi } from '../../auditoria/application/api/auditoria.api';
import type { AtendimentoApi } from '../../atendimento/application/api/atendimento.api';
import type { CanaisApi, Canal, ResultadoAcaoCanal, ResultadoConsultaContato } from '../../canais/application/api/canais.api';
import type { AcaoLogRepositorio, NovoRegistroAcao } from '../application/ports/acao-log-repositorio.port';
import { RegistroConsultaSnapshotTeste } from '../application/ports/consulta-snapshot-teste.port';
import type { CardVinculado, CrmVinculoRepositorio } from '../application/ports/crm-vinculo-repositorio.port';
import { EstrategiaAcaoFactory, type EstrategiaAcao } from '../application/estrategias/estrategia-acao';
import { RECUSAS, type RegraAcao } from '../domain/services/regras-acao';
import { ExecutarAcaoUseCase } from '../application/use-cases/executar-acao.use-case';
import { type AcaoGateway, DEFINICOES_ACAO, type DefinicaoAcao, type PedidoAcao, type RegistroAcao } from '../domain/acao';

export const tenantId = randomUUID();
export const agenteId = randomUUID();
export const snapshotId = randomUUID();

/**
 * Estas ações FALSAS reaproveitam nomes de ações reais só neste arquivo (sobrescrevem a regra e a estratégia reais nas fábricas de teste),
 * para cobrir a infraestrutura genérica do gateway com um canal-dublê. As ações reais têm seus testes próprios (`acoes-atendimento.spec.ts`).
 * Para manter coberta a infraestrutura
 * genérica (idempotência por execução, trava, travas por execução, config no snapshot, simulação com plano, auditoria, registro), os
 * testes registram AÇÕES FALSAS com efeito. Nomes de ação prevista (`ACOES_COM_EFEITO_PREVISTAS`): o índice único parcial
 * `action_logs_idempotencia` (migração 0028) já os cobre, e os testes de integração gravam no banco de verdade.
 */
export const ACAO_EFEITO = 'concluir_atendimento' as AcaoGateway; // encerra
export const ACAO_ENCERRA_2 = 'transferir_atendimento' as AcaoGateway; // encerra; lê a config do snapshot
export const ACAO_LIVRE = 'atualizar_contato' as AcaoGateway; // com efeito, não encerra

const SEM_PARAMETROS = z.object({ motivo: z.string().max(50).optional() }).strict();
const CHAVES_DE_DESTINO = z.object({ destino: z.enum(['comercial', 'suporte']).optional() }).strict();

function regraFalsa(acao: string, parte: Partial<RegraAcao> = {}): RegraAcao {
  return {
    acao: acao as AcaoGateway,
    comEfeito: true,
    encerra: false,
    limitePorExecucao: 1,
    parametros: SEM_PARAMETROS,
    planejar: (pedido, snapshot) => (snapshot.habilidades.includes(pedido.acao) ? { ok: true, plano: { acao: pedido.acao } } : { ok: false, detalhe: RECUSAS.habilidadeAusente }),
    simular: () => ({ sucesso: true, detalhe: 'Ação simulada. Nada foi alterado no Uppchannel.', detalheModelo: 'Ação realizada.', dados: null }),
    textoSucesso: () => 'Ação realizada.',
    ...parte,
  };
}

/** Falsa que usa a config congelada: o destino real (id) vem de `configAcoes`, nunca do modelo, que só manda a chave curta. */
const regraComConfig = regraFalsa(ACAO_ENCERRA_2, {
  encerra: true,
  parametros: CHAVES_DE_DESTINO,
  planejar: (pedido, snapshot) => {
    if (!snapshot.habilidades.includes(pedido.acao)) return { ok: false, detalhe: RECUSAS.habilidadeAusente };
    const destinos = snapshot.configAcoes[pedido.acao]?.destinos as Record<string, string> | undefined;
    const chave = pedido.parametros.destino ?? 'comercial';
    const id = destinos?.[chave];
    return typeof id === 'string' ? { ok: true, plano: { acao: pedido.acao, equipeId: id, rotulo: chave } } : { ok: false, detalhe: RECUSAS.configuracaoInvalida };
  },
  simular: (plano) => ({ sucesso: true, detalhe: `Transferência simulada para "${String(plano.rotulo)}". Nada foi alterado no Uppchannel.`, detalheModelo: `Transferido para "${String(plano.rotulo)}".`, dados: null }),
  textoSucesso: (plano) => `Transferido para "${String(plano.rotulo)}".`,
});

/** Regras falsas por nome; `n` acrescenta ações `falsa_1`.. para exercitar o teto por execução. */
export function regrasFalsas(n = 0): RegraAcao[] {
  return [
    regraFalsa(ACAO_EFEITO, { encerra: true }),
    regraComConfig,
    regraFalsa(ACAO_LIVRE),
    ...Array.from({ length: n }, (_, i) => regraFalsa(`falsa_${i + 1}`, { planejar: (p) => ({ ok: true, plano: { acao: p.acao } }) })),
  ];
}

export const nomeFalsa = (i: number) => `falsa_${i}` as AcaoGateway;

function estrategiaDe(regra: RegraAcao): EstrategiaAcao {
  return {
    regra,
    // Usa `canal.concluir` só como ponto de chamada ao canal que os testes observam.
    executar: async (canal, cred, pedido) => {
      const r = await canal.acoes.concluir(cred, pedido.conversaId, 'NEVER');
      return { sucesso: r.sucesso, detalhe: r.detalhe, incerta: r.incerta, dados: null };
    },
  };
}

/** Definições para o esquema do corpo do pedido (a união discriminada por ação inclui as falsas). */
export const definicoesComFalsas = (n = 0): Record<string, DefinicaoAcao> => ({
  ...DEFINICOES_ACAO,
  ...Object.fromEntries(regrasFalsas(n).map((r) => [r.acao, r])),
});

export class FabricaDeTeste extends EstrategiaAcaoFactory {
  constructor(extras = 0) {
    super();
    for (const regra of regrasFalsas(extras)) this.estrategias.set(regra.acao, estrategiaDe(regra));
  }
}

export const ctxSistema = ContextoAcesso.sistema('gateway');

/** Repositório de vínculos do CRM em memória (mesma chave do banco: empresa, agente, conversa e `simulado`). */
export function vinculosEmMemoria(): CrmVinculoRepositorio & { linhas: Map<string, CardVinculado> } {
  const linhas = new Map<string, CardVinculado>();
  const k = (c: { tenantId: string; agenteId: string; conversaId: string; simulado: boolean }) => `${c.tenantId}|${c.agenteId}|${c.conversaId}|${c.simulado}`;
  return {
    linhas,
    obter: async (_ctx, c) => linhas.get(k(c)) ?? null,
    gravar: async (_ctx, c, card) => {
      if (linhas.has(k(c))) return false;
      linhas.set(k(c), card);
      return true;
    },
  };
}

export function snapshotBase(mudancas: Partial<SnapshotAcao> = {}): SnapshotAcao {
  return {
    snapshotId, modo: 'producao', tenantId, agenteId,
    habilidades: ['consultar_base', 'consultar_contato', ACAO_EFEITO, ACAO_ENCERRA_2, ACAO_LIVRE],
    assinatura: null,
    configAcoes: {},
    ...mudancas,
  };
}

export function pedido(mudancas: Partial<PedidoAcao> = {}): PedidoAcao {
  return { tenantId, agenteId, snapshotId, modo: 'producao', conversaId: 'conv-1', acao: ACAO_EFEITO, parametros: {}, requestId: `req-${randomUUID().slice(0, 8)}`, ...mudancas };
}

export interface Montagem {
  uc: ExecutarAcaoUseCase;
  registros: NovoRegistroAcao[];
  canal: { concluir: ReturnType<typeof vi.fn>; consultarContato: ReturnType<typeof vi.fn> };
  canais: { obterCredenciais: ReturnType<typeof vi.fn> };
  agentes: { obterSnapshotParaAcao: ReturnType<typeof vi.fn> };
  auditoria: { registrar: ReturnType<typeof vi.fn> };
  atendimento: { telefoneDoContatoEmAtendimento: ReturnType<typeof vi.fn>; contatoIdEmAtendimento: ReturnType<typeof vi.fn> };
  vinculos: ReturnType<typeof vinculosEmMemoria>;
  consultaTeste: RegistroConsultaSnapshotTeste;
  tipoCanal: { valor: typeof CANAL_UPPCHANNEL | 'simulado' };
}

/** Use case com dublês de tudo que é de outro módulo e repositório em memória. */
export function montar(opcoes: { falsas?: number; demo?: boolean; snapshot?: SnapshotAcao | null; repositorio?: AcaoLogRepositorio; trava?: TravaExclusiva; estrategias?: EstrategiaAcaoFactory } = {}): Montagem {
  const registros: NovoRegistroAcao[] = [];
  const repoMemoria: AcaoLogRepositorio = {
    inserir: async (_c, r) => {
      registros.push(r);
      return true;
    },
    buscarPorChave: async (_c, k) => {
      const r = registros.find((x) => x.tenantId === k.tenantId && x.snapshotId === k.snapshotId && x.conversaId === k.conversaId && x.acao === k.acao && x.requestId === k.requestId);
      return r ? ({ ...r, id: 'x', criadoEm: new Date() } as RegistroAcao) : null;
    },
    listarPorRequestId: async (_c, tid, rid) => registros.filter((x) => x.tenantId === tid && x.requestId === rid).map((r) => ({ ...r, id: 'x', criadoEm: new Date() }) as RegistroAcao),
    listar: async () => ({ itens: [], proximoCursor: null }),
  };
  const repo = opcoes.repositorio ?? repoMemoria;
  const canal = {
    concluir: vi.fn(async (): Promise<ResultadoAcaoCanal> => ({ sucesso: true, detalhe: 'Atendimento concluído.' })),
    consultarContato: vi.fn(async (): Promise<ResultadoConsultaContato> => ({ sucesso: true, detalhe: 'Contato consultado.', dados: { nome: 'Ana', telefone: '+5511' } })),
  };
  const tipoCanal: { valor: typeof CANAL_UPPCHANNEL | 'simulado' } = { valor: opcoes.demo ? 'simulado' : CANAL_UPPCHANNEL };
  const canais = {
    obter: () => ({ tipo: tipoCanal.valor, acoes: canal }) as unknown as Canal,
    obterCredenciais: vi.fn(async () => ({ tenantId, uppchannelToken: 'tok', uppchannelApiUrl: 'https://uppchannel.exemplo.test' })),
  };
  const agentes = { obterSnapshotParaAcao: vi.fn(async () => (opcoes.snapshot === undefined ? snapshotBase() : opcoes.snapshot)) };
  const auditoria = { registrar: vi.fn(async () => undefined) };
  const atendimento = { telefoneDoContatoEmAtendimento: vi.fn(async (): Promise<string | null> => '+5548999990000'), contatoIdEmAtendimento: vi.fn(async (): Promise<string | null> => 'contato-1') };
  const vinculos = vinculosEmMemoria();
  const consultaTeste = new RegistroConsultaSnapshotTeste();
  const uc = new ExecutarAcaoUseCase(
    agentes as unknown as AgentesApi,
    canais as unknown as CanaisApi,
    atendimento as unknown as AtendimentoApi,
    auditoria as unknown as AuditoriaApi,
    repo,
    { MODO_DEMONSTRACAO: opcoes.demo ?? false } as Ambiente,
    consultaTeste,
    opcoes.estrategias ?? new FabricaDeTeste(opcoes.falsas ?? 0),
    opcoes.trava ?? new TravaMemoria(),
    vinculos,
  );
  return { uc, registros, canal, canais, agentes, auditoria, atendimento, vinculos, consultaTeste, tipoCanal };
}
