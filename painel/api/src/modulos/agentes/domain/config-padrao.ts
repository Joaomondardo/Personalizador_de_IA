import { condutaPadrao } from '../../../compartilhado/domain/regras-conduta';
import { LIMITE_TOKENS_RESPOSTA_PADRAO } from '../../../compartilhado/domain/formatacao-mensagem';
import { semHabilidadesRetiradas } from '../../../compartilhado/domain/config-acoes';
import type { ConfigAgente } from './config-agente';

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function configVazia(): ConfigAgente {
  return {
    identidade: { nome: '', assinar: false },
    tom: { preset: 'proximo', formato: 'automatico', exemplo: '', notas: '' },
    objetivo: { descricao: '' },
    comportamento: { descricao: '' },
    formatacao: { modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: LIMITE_TOKENS_RESPOSTA_PADRAO } },
    habilidades: { ativas: [] },
    regras: { cliente: [], conduta: condutaPadrao() },
    ia: {
      provedorId: null,
      modelo: '',
      esforco: null,
      temperatura: null,
      instrucoes: { ativas: false, texto: '' },
      tetoTokens: { ativo: false, valor: 4000 },
      envio: { modo: 'imediato', atrasoSegundos: 0 },
    },
    problemas: { mensagem: '' },
    memoria: { modo: 'sessao' },
  };
}

function mesclar<T extends object>(padrao: T, bruto: unknown): T {
  if (!ehRegistro(bruto)) return padrao;
  const saida: Record<string, unknown> = { ...(padrao as Record<string, unknown>) };
  for (const [chave, valor] of Object.entries(bruto)) {
    if (valor === undefined) continue;
    const base = (padrao as Record<string, unknown>)[chave];
    saida[chave] = ehRegistro(base) && ehRegistro(valor) ? mesclar(base, valor) : valor;
  }
  return saida as T;
}

/**
 * Completa o JSON do rascunho com os valores neutros do que faltar (perfil antigo, versão antiga),
 * para o compilador e a validação nunca tropeçarem em seção ausente. Não valida tipos de folha:
 * o rascunho só é gravado depois da PoliticaCampos.
 */
export function normalizarConfig(bruto: unknown): ConfigAgente {
  return mesclar(configVazia(), bruto);
}

/**
 * `normalizarConfig` do RASCUNHO: além de completar o que falta, tira as habilidades retiradas de `habilidades.ativas` e `habilidades.acoes`.
 * Vale para ler (compilar, avaliar, mostrar) e para gravar (criar, alterar, restaurar, duplicar). NÃO usar em versão publicada: ela segue como
 * foi publicada (o gateway e o motor ainda executam a ação `transferir_atendimento` das versões antigas).
 */
export function normalizarRascunho(bruto: unknown): ConfigAgente {
  const config = normalizarConfig(bruto);
  const habilidades = semHabilidadesRetiradas(config.habilidades);
  return habilidades === config.habilidades ? config : { ...config, habilidades };
}

/** Patch do rascunho (chaves `"secao.campo"`) sem as habilidades retiradas em `habilidades.ativas` e `habilidades.acoes`: descartadas em silêncio. */
export function patchSemHabilidadesRetiradas(patch: Record<string, unknown>): Record<string, unknown> {
  const limpo = semHabilidadesRetiradas({ ativas: patch['habilidades.ativas'], acoes: patch['habilidades.acoes'] });
  const saida = { ...patch };
  if ('habilidades.ativas' in patch) saida['habilidades.ativas'] = limpo.ativas;
  if ('habilidades.acoes' in patch) saida['habilidades.acoes'] = limpo.acoes;
  return saida;
}

export function clonarJson<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}
