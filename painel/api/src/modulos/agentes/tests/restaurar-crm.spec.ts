import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { PerfilAgente } from '../../perfis/application/api/perfis.api';
import { PerfisApiService } from '../../perfis/application/api/perfis-api.service';
import { RestaurarVersaoUseCase } from '../application/use-cases/restaurar-versao.use-case';
import type { ConfigAgente } from '../domain/config-agente';
import { congelarConfig } from '../domain/services/config-versao';
import { hashRascunho } from '../domain/hash';
import { configDeTeste } from './fixtures';

/** Restaurar copia as habilidades do CRM como foram publicadas: cada ação é uma habilidade, e nenhuma é ligada a mais. */

const CRIAR = 'criar_card_crm';
const painel = { id: 'p1', nome: 'Vendas' };
const etapa = { chave: 'proposta', id: 'e2', nome: 'Proposta' };

const tenantId = randomUUID();
const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'Gestora', tenantId, papel: 'CLIENTE_GESTOR', requestId: 'r1' });

function perfil(habilidades: Record<string, 'edicao' | 'leitura' | 'oculto'>): PerfilAgente {
  return {
    id: 'perfil-1', nome: 'P', descricao: '', funcao: '', metodo: '', idioma: 'português do Brasil', regrasProtegidas: [], padroes: {},
    permissoes: { 'habilidades.ativas': 'edicao' }, habilidades, limites: {}, ativo: true, todasEmpresas: true,
  } as unknown as PerfilAgente;
}

/** Restaura a versão 1 (publicada só com `criar_card_crm`) para o rascunho; devolve as `ativas` que ficaram no rascunho. */
async function restaurar(opcoes: { perfil: PerfilAgente; configCriar?: Record<string, unknown>; de?: Partial<ConfigAgente>; versao?: Partial<ConfigAgente> }) {
  const rascunho = configDeTeste(opcoes.de ?? { habilidades: { ativas: ['consultar_base'] } });
  const daVersao: ConfigAgente = configDeTeste(opcoes.versao ?? { habilidades: { ativas: ['consultar_base', CRIAR], acoes: { [CRIAR]: opcoes.configCriar ?? {} } } as never });
  const versao = {
    id: 'v1', numero: 1, agentId: 'a1', tenantId, config: congelarConfig(daVersao, [], { perfilId: 'perfil-1', perfilNome: 'P', rascunhoHash: 'h', formatoVersao: 1, identidade: null }),
    execucao: { versao_contrato: 1 },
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
    perfilParaLeitura: vi.fn(async () => ({ perfil: opcoes.perfil, indisponivel: false })),
    calcularAvisoBase: vi.fn(async () => null),
    registrarRevisao: vi.fn(async () => 2),
  };
  const uc = new RestaurarVersaoUseCase(
    servico as never,
    { executar: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({}) } as never,
    new PerfisApiService(null as never),
    { registrar: vi.fn(async () => undefined) } as never,
    { executar: vi.fn(async () => ({ alertasBase: [] })) } as never,
  );
  const r = await uc.executar(ctx, 'a1', 1, { confirmar: true, revisaoBase: 1 });
  return { ativas: (gravado as ConfigAgente | null)?.habilidades.ativas, objetivo: (gravado as ConfigAgente | null)?.objetivo.id, r, servico };
}

describe('restaurar versão com habilidade do CRM (gestor)', () => {
  const perfilCompleto = perfil({ consultar_base: 'edicao', [CRIAR]: 'edicao', alterar_card_crm: 'edicao', anotar_card: 'edicao', marcar_resultado_card: 'edicao' });

  it('versão publicada só com criar card volta só com criar card, com ou sem limite, mesmo com o perfil liberando as quatro ações', async () => {
    for (const configCriar of [{}, { painel, etapas: [etapa] }]) {
      const { ativas, r, servico } = await restaurar({ perfil: perfilCompleto, configCriar });
      expect(ativas, JSON.stringify(configCriar)).toEqual(['consultar_base', CRIAR]);
      expect(r.camposNaoRestaurados).toEqual([]);
      expect(servico.exigirPerfil).toHaveBeenCalledTimes(1); // só o do caminho do cliente
    }
  });
});

describe('restaurar versão do Gestor de Relatórios com outro objetivo (gestor)', () => {
  const LER = 'ler_atividade_agentes';
  // A habilidade é travada (só leitura): quem liga e desliga é o objetivo, então ela volta junto com ele.
  const travado = (objetivo: 'edicao' | 'leitura') => {
    const p = perfil({ consultar_base: 'edicao', [LER]: 'leitura' });
    return { ...p, permissoes: { ...p.permissoes, 'objetivo.id': objetivo }, objetivos: ['relatorio-agentes', 'relatorio-atendimento'].map((id) => ({ id, titulo: id, descricao: '', perguntas: [] })) } as unknown as PerfilAgente;
  };
  const com = { objetivo: { id: 'relatorio-agentes', respostas: {} }, habilidades: { ativas: ['consultar_base', LER] } } as Partial<ConfigAgente>;
  const sem = { objetivo: { id: 'relatorio-atendimento', respostas: {} }, habilidades: { ativas: ['consultar_base'] } } as Partial<ConfigAgente>;

  it('volta para o objetivo dos agentes de IA: a habilidade liga; volta para o de atendimento: desliga; nada fica como não restaurado', async () => {
    const liga = await restaurar({ perfil: travado('edicao'), de: sem, versao: com });
    expect([liga.objetivo, liga.ativas, liga.r.camposNaoRestaurados]).toEqual(['relatorio-agentes', ['consultar_base', LER], []]);
    const desliga = await restaurar({ perfil: travado('edicao'), de: com, versao: sem });
    expect([desliga.objetivo, desliga.ativas, desliga.r.camposNaoRestaurados]).toEqual(['relatorio-atendimento', ['consultar_base'], []]);
  });

  it('objetivo que o cliente não pode mudar não volta, e a habilidade também não', async () => {
    const { objetivo, ativas, r } = await restaurar({ perfil: travado('leitura'), de: sem, versao: com });
    expect([objetivo, ativas]).toEqual(['relatorio-atendimento', ['consultar_base']]);
    expect(r.camposNaoRestaurados.map((c) => c.campo)).toContain('habilidades.ativas');
  });
});
