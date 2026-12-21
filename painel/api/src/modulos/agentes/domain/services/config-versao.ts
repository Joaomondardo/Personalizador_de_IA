import type { ConfigAgente } from '../config-agente';
import { normalizarConfig } from '../config-padrao';
import type { VinculoBaseAgente } from '../hash';
import { VERSAO_FORMATO } from './versao-formato';

/** Base como ficou congelada na versão: nome só para exibir, revisão para reproduzir. */
export interface BaseCongelada {
  baseId: string;
  baseNome: string;
  revisaoId: string;
  numero: number;
}

export interface MetaVersao {
  perfilId: string;
  perfilNome: string;
  /** `hashRascunho` no instante da publicação: base de "publicado com alterações pendentes". */
  rascunhoHash: string;
  /** `VERSAO_FORMATO` do compilador na publicação. Ausente (versão antiga) = formato 0. */
  formatoVersao?: number;
  /** Identidade de comportamento na publicação (`ResultadoCompilacao.identidade`). Ausente (versão antiga) = desconhecida. */
  identidade?: string | null;
  /**
   * Marca da checagem de conflito (DEV-364): alguém publicou esta versão mesmo com o aviso de que regras podem se contradizer. Só existe quando
   * é `true` (versão sem conflito confirmado não leva a marca). `checagemId` aponta a linha de `checagens_conflito`, que some em 90 dias: a marca fica.
   */
  conflitoConfirmado?: true;
  checagemId?: string;
}

/**
 * Regra única do aviso "prompt desatualizado" e do `SEM_ALTERACOES`: o comportamento do que está publicado difere do que o código compilaria hoje.
 * Versão sem marca tem formato 0 e dá `true`. Voltar o código a um formato menor também dá `true` (a identidade difere): conservador.
 */
export function comportamentoDaVersaoMudou(meta: MetaVersao | null, identidadeAtual: string): boolean {
  return (meta?.formatoVersao ?? 0) < VERSAO_FORMATO || meta?.identidade !== identidadeAtual;
}

/**
 * Medida do consumo por mensagem congelada na versão (ADR teto-de-tokens-por-mensagem, seção 6.3). É MEDIDA, não configuração do agente:
 * fica fora de `configParaHash` (senão todo agente viraria "publicado com alterações pendentes" ao mudar o estimador). Só números e booleanos.
 * Versões de antes de 19/12/2026 trazem também `limitePorMensagem`, `maximoAbsoluto`, `excecaoConfirmada` e `modo`: o limite saiu e ninguém os lê.
 */
export interface ConsumoCongelado {
  versaoEstimador: number;
  metodo?: 'tokenizador' | 'aproximacao';
  codificacao?: 'o200k_base' | 'cl100k_base' | null;
  estimativaSimples?: number;
  estimativaComAcoes?: number;
  estimativaFormatacao?: number;
  estimativaIndisponivel: boolean;
}

/** `agent_versions.config`: a config do agente mais os vínculos de base, o perfil e, quando houve estimativa, o consumo congelados. */
export type ConfigVersao = ConfigAgente & { conhecimento: { bases: BaseCongelada[] }; meta: MetaVersao; consumo?: ConsumoCongelado };

export function congelarConfig(config: ConfigAgente, bases: BaseCongelada[], meta: MetaVersao, consumo?: ConsumoCongelado): ConfigVersao {
  const ordenadas = [...bases].sort((a, b) => (a.baseId < b.baseId ? -1 : a.baseId > b.baseId ? 1 : 0));
  return { ...config, conhecimento: { bases: ordenadas }, meta, ...(consumo ? { consumo } : {}) };
}

export interface VersaoDescongelada {
  config: ConfigAgente;
  vinculos: VinculoBaseAgente[];
  bases: BaseCongelada[];
  meta: MetaVersao | null;
}

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Separa a config do agente (volta ao rascunho) dos vínculos e do meta (ficam só na versão). */
export function descongelarConfig(bruto: unknown): VersaoDescongelada {
  const registro = ehRegistro(bruto) ? bruto : {};
  // `consumo` é medida da versão, não config do agente: nunca volta ao rascunho (restaurar versão) nem entra no hash.
  const { conhecimento, meta, consumo: _consumo, ...resto } = registro;
  const basesBrutas = ehRegistro(conhecimento) && Array.isArray(conhecimento.bases) ? conhecimento.bases : [];
  const bases = basesBrutas
    .filter((b): b is Record<string, unknown> => ehRegistro(b) && typeof b.baseId === 'string' && typeof b.revisaoId === 'string')
    .map((b) => ({
      baseId: String(b.baseId),
      baseNome: typeof b.baseNome === 'string' ? b.baseNome : '',
      revisaoId: String(b.revisaoId),
      numero: typeof b.numero === 'number' ? b.numero : 0,
    }));
  const m = ehRegistro(meta) && typeof meta.rascunhoHash === 'string'
    ? {
        perfilId: String(meta.perfilId ?? ''),
        perfilNome: String(meta.perfilNome ?? ''),
        rascunhoHash: meta.rascunhoHash,
        formatoVersao: typeof meta.formatoVersao === 'number' && Number.isInteger(meta.formatoVersao) ? meta.formatoVersao : 0,
        identidade: typeof meta.identidade === 'string' ? meta.identidade : null,
        ...(meta.conflitoConfirmado === true ? { conflitoConfirmado: true as const } : {}),
        ...(meta.conflitoConfirmado === true && typeof meta.checagemId === 'string' ? { checagemId: meta.checagemId } : {}),
      }
    : null;
  return {
    config: normalizarConfig(resto),
    vinculos: bases.map((b) => ({ baseId: b.baseId, revisaoId: b.revisaoId })),
    bases,
    meta: m,
  };
}
