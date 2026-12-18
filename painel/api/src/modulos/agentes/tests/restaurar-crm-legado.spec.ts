import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { converterCrmLegado } from '../../../compartilhado/domain/config-acoes';
import type { PerfilAgente } from '../../perfis/application/api/perfis.api';
import { PerfisApiService } from '../../perfis/application/api/perfis-api.service';
import { RestaurarVersaoUseCase } from '../application/use-cases/restaurar-versao.use-case';
import type { ConfigAgente } from '../domain/config-agente';
import { congelarConfig } from '../domain/services/config-versao';
import { hashRascunho } from '../domain/hash';
import { configDeTeste } from './fixtures';

/** 16/12/2026: restaurar versão publicada antes da separação das habilidades liga as quatro ações do CRM (as que a versão permitia e o perfil libera). */

const CRIAR = 'criar_card_crm';
const TODAS = [CRIAR, 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'];
const liberaTudo = () => true;
const painel = { id: 'p1', nome: 'Vendas' };
const etapa = { chave: 'proposta', id: 'e2', nome: 'Proposta', quandoUsar: 'Quando pedir preço' };
const motivo = { chave: 'preco', id: 'm1', nome: 'Preço' };

describe('converterCrmLegado (pura)', () => {
  it('sem limite (sem painel): liga as quatro, na ordem, sem sobrescrever o que já estava ligado', () => {
    const r = converterCrmLegado({ ativas: ['consultar_base', CRIAR], acoes: { [CRIAR]: {} } }, liberaTudo);
    expect(r.ativas).toEqual(['consultar_base', ...TODAS]);
    const jaLigada = converterCrmLegado({ ativas: [CRIAR, 'anotar_card'], acoes: {} }, liberaTudo);
    expect(jaLigada.ativas).toEqual([CRIAR, 'anotar_card', 'alterar_card_crm', 'marcar_resultado_card']);
  });

  it('com painel: liga só o que o legado permitia e leva etapas e motivos, sem os campos legados', () => {
    const legado = { ativas: [CRIAR], acoes: { [CRIAR]: { painel, etapas: [etapa], permitirMover: true, permitirAnotar: false, resultado: { permitirPerdido: true, motivos: [motivo] } } } };
    const r = converterCrmLegado(legado, liberaTudo);
    expect(r.ativas).toEqual([CRIAR, 'alterar_card_crm', 'marcar_resultado_card']);
    expect(r.acoes).toEqual({
      [CRIAR]: { painel, etapas: [etapa] },
      alterar_card_crm: { etapas: [{ chave: 'proposta', id: 'e2', nome: 'Proposta' }] },
      marcar_resultado_card: { motivos: [motivo] },
    });
    // Com painel e sem nenhuma permissão, só criar.
    expect(converterCrmLegado({ ativas: [CRIAR], acoes: { [CRIAR]: { painel } } }, liberaTudo).ativas).toEqual([CRIAR]);
    expect(legado.ativas).toEqual([CRIAR]); // não altera o original
  });

  it('só liga as que o perfil libera; sem `criar_card_crm` ativa nada muda (mesmo objeto)', () => {
    const r = converterCrmLegado({ ativas: [CRIAR], acoes: {} }, (c) => c !== 'anotar_card');
    expect(r.ativas).toEqual([CRIAR, 'alterar_card_crm', 'marcar_resultado_card']);
    const sem = { ativas: ['consultar_base'], acoes: {} };
    expect(converterCrmLegado(sem, liberaTudo)).toBe(sem);
  });
});

const tenantId = randomUUID();
const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'r1' });

function perfil(habilidades: Record<string, 'edicao' | 'leitura' | 'oculto'>): PerfilAgente {
  return {
    id: 'perfil-1', nome: 'P', descricao: '', funcao: '', metodo: '', idioma: 'português do Brasil', regrasProtegidas: [], padroes: {},
    permissoes: { 'habilidades.ativas': 'edicao' }, habilidades, limites: {}, ativo: true, todasEmpresas: true,
  } as unknown as PerfilAgente;
}

/** Restaura a versão 1 (config legada com `criar_card_crm`) para o rascunho; devolve as `ativas` que ficaram no rascunho. */
async function restaurar(opcoes: { perfil: PerfilAgente; manifesto?: Record<string, unknown>; legado?: Record<string, unknown> }) {
  const rascunho = configDeTeste({ habilidades: { ativas: ['consultar_base'] } });
  const daVersao: ConfigAgente = configDeTeste({ habilidades: { ativas: ['consultar_base', CRIAR], acoes: { [CRIAR]: opcoes.legado ?? {} } } as never });
  const versao = {
    id: 'v1', numero: 1, agentId: 'a1', tenantId, config: congelarConfig(daVersao, [], { perfilId: 'perfil-1', perfilNome: 'P', rascunhoHash: 'h', formatoVersao: 1, identidade: null }),
    execucao: { versao_contrato: 1, ...(opcoes.manifesto ?? {}) },
  };
  const agente = { id: 'a1', tenantId, profileId: 'perfil-1', nome: 'Lia', status: 'RASCUNHO', rascunho, rascunhoHash: hashRascunho(rascunho, []), versaoPublicadaId: null };
  let gravado: ConfigAgente | null = null;
  const repositorio = {
    obterVersaoPorNumero: vi.fn(async () => versao),
    contarRevisoesRascunho: vi.fn(async () => 1),
    obterVinculos: vi.fn(async () => []),
    substituirVinculos: vi.fn(async () => undefined),
    atualizarRascunho: vi.fn(async (_c: unknown, _id: string, dados: { rascunho: ConfigAgente }) => {
      gravado = dados.rascunho;
    }),
  };
  const servico = {
    repositorio,
    exigirAgente: vi.fn(async () => agente),
    exigirNaoArquivado: vi.fn(),
    exigirPerfil: vi.fn(async () => opcoes.perfil),
    calcularAvisoBase: vi.fn(async () => null),
    registrarRevisao: vi.fn(async () => 2),
  };
  const uc = new RestaurarVersaoUseCase(
    servico as never,
    { executar: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({}) } as never,
    new PerfisApiService(null as never),
    { registrar: vi.fn(async () => undefined) } as never,
    { executar: vi.fn(async () => ({})) } as never,
  );
  const r = await uc.executar(ctx, 'a1', 1, { confirmar: true });
  return { ativas: (gravado as ConfigAgente | null)?.habilidades.ativas, r, servico };
}

describe('restaurar versão antiga do CRM (gestor)', () => {
  const perfilCompleto = perfil({ consultar_base: 'edicao', [CRIAR]: 'edicao', alterar_card_crm: 'edicao', anotar_card: 'edicao', marcar_resultado_card: 'edicao' });

  it('versão sem `acoes_por_habilidade`: as quatro ações voltam ligadas', async () => {
    const { ativas, r } = await restaurar({ perfil: perfilCompleto });
    expect(ativas).toEqual(['consultar_base', CRIAR, 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card']);
    expect(r.camposNaoRestaurados).toEqual([]);
  });

  it('só liga as que o perfil libera hoje (sem erro nem campo "não restaurado")', async () => {
    const parcial = perfil({ consultar_base: 'edicao', [CRIAR]: 'edicao', anotar_card: 'edicao', alterar_card_crm: 'leitura' });
    const { ativas, r } = await restaurar({ perfil: parcial });
    expect(ativas).toEqual(['consultar_base', CRIAR, 'anotar_card']);
    expect(r.camposNaoRestaurados).toEqual([]);
  });

  it('versão do formato novo (com `acoes_por_habilidade`) fica como foi publicada: só criar card', async () => {
    const { ativas, servico } = await restaurar({ perfil: perfilCompleto, manifesto: { acoes_por_habilidade: true } });
    expect(ativas).toEqual(['consultar_base', CRIAR]);
    expect(servico.exigirPerfil).toHaveBeenCalledTimes(1); // o do caminho do cliente; a conversão nem o consultou
  });

  it('respeita o que a versão antiga permitia: com painel e sem permissões, só criar', async () => {
    const { ativas } = await restaurar({ perfil: perfilCompleto, legado: { painel, etapas: [etapa], permitirMover: true } });
    expect(ativas).toEqual(['consultar_base', CRIAR, 'alterar_card_crm']);
  });
});
