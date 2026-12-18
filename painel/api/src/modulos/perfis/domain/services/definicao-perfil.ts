import {
  CAMPOS_COM_LIMITE,
  CAMPOS_DE_CONFIG,
  CAMPOS_LISTA,
  CAMPOS_PERMISSAO,
  CHAVE_LIMITE_RESPOSTA,
  ehCampoConhecido,
  IDS_REGRAS_PADRAO,
  MAXIMO_LIMITE_CONFIGURAVEL,
  TETO_TEXTO_LONGO,
} from '../campos';
import { CHAVES_LIMITES_CONSUMO, validarLimitesConsumo } from '../../../../compartilhado/domain/limites-consumo';
import type { DefinicaoPerfil } from '../perfil';
import { validarValorCampo } from './valor-campo';

export interface ProblemaDefinicao {
  /** Caminho com pontos, ex.: `permissoes.ia.modelo` ou `padroes.identidade.nome`. */
  campo: string;
  mensagem: string;
}

const NIVEIS = ['oculto', 'leitura', 'edicao'];
const ID_REGRA = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CHAVE_HABILIDADE = /^[a-z0-9_]{1,60}$/;
const MAXIMO_REGRAS = 30;
const MAXIMO_TEXTO_REGRA = 1000;

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Chaves aceitas em `limites`: os 12 textos, as listas (por item), o tamanho da resposta e, opcionais, os dois limites de consumo por mensagem
 * (`consumo.limitePorMensagem` e `consumo.maximoAbsoluto`; ausentes valem o padrão do código).
 */
export const CHAVES_DE_LIMITE: readonly string[] = [...CAMPOS_COM_LIMITE, ...CAMPOS_LISTA, CHAVE_LIMITE_RESPOSTA, ...CHAVES_LIMITES_CONSUMO];
/** Chaves que a Upp precisa informar. As listas têm limite padrão do domínio. */
export const CHAVES_DE_LIMITE_OBRIGATORIAS: readonly string[] = [...CAMPOS_COM_LIMITE, CHAVE_LIMITE_RESPOSTA];

function lerFolha(padroes: Record<string, unknown>, campo: string): unknown {
  const [secao, nome] = campo.split('.') as [string, string];
  const s = padroes[secao];
  return ehRegistro(s) ? s[nome] : undefined;
}

/** Só as folhas conhecidas do rascunho, copiadas dos padrões. Descarta qualquer outra chave. */
export function normalizarPadroes(padroes: Record<string, unknown>): Record<string, unknown> {
  const saida: Record<string, Record<string, unknown>> = {};
  for (const campo of CAMPOS_DE_CONFIG) {
    const valor = lerFolha(padroes, campo);
    if (valor === undefined) continue;
    const [secao, nome] = campo.split('.') as [string, string];
    (saida[secao] ??= {})[nome] = valor;
  }
  return saida;
}

/**
 * Regras de consistência de um perfil (spec 2.2, 5.1, 5.6): `permissoes` cobre exatamente as folhas
 * conhecidas, `limites` tem as chaves certas, as quatro regras protegidas padrão continuam presentes
 * e `padroes` traz todas as folhas do rascunho dentro dos limites. A existência das habilidades no
 * catálogo é conferida pelo use case (precisa do módulo habilidades).
 */
export function validarDefinicaoPerfil(def: DefinicaoPerfil): ProblemaDefinicao[] {
  const problemas: ProblemaDefinicao[] = [];

  // permissoes: exatamente as folhas conhecidas, com nível válido.
  for (const campo of CAMPOS_PERMISSAO) {
    if (!(campo in def.permissoes)) problemas.push({ campo: `permissoes.${campo}`, mensagem: 'Defina o nível deste campo.' });
  }
  for (const [campo, nivel] of Object.entries(def.permissoes)) {
    if (!ehCampoConhecido(campo)) problemas.push({ campo: `permissoes.${campo}`, mensagem: 'Campo não reconhecido.' });
    else if (!NIVEIS.includes(nivel)) problemas.push({ campo: `permissoes.${campo}`, mensagem: 'Nível inválido: use oculto, leitura ou edicao.' });
  }

  for (const [chave, nivel] of Object.entries(def.habilidades)) {
    if (!CHAVE_HABILIDADE.test(chave)) problemas.push({ campo: `habilidades.${chave}`, mensagem: 'Chave de habilidade inválida.' });
    else if (!NIVEIS.includes(nivel)) problemas.push({ campo: `habilidades.${chave}`, mensagem: 'Nível inválido: use oculto, leitura ou edicao.' });
  }

  // limites
  for (const [chave, valor] of Object.entries(def.limites)) {
    if (!CHAVES_DE_LIMITE.includes(chave)) problemas.push({ campo: `limites.${chave}`, mensagem: 'Limite não reconhecido.' });
    else if (CHAVES_LIMITES_CONSUMO.includes(chave)) continue; // faixa e ordem conferidas abaixo, juntas
    else {
      const maximo = TETO_TEXTO_LONGO[chave as keyof typeof TETO_TEXTO_LONGO] ?? MAXIMO_LIMITE_CONFIGURAVEL;
      if (!Number.isInteger(valor) || valor < 1 || valor > maximo) {
        problemas.push({ campo: `limites.${chave}`, mensagem: `Use um número inteiro de 1 a ${maximo}.` });
      }
    }
  }
  for (const p of validarLimitesConsumo(def.limites)) problemas.push({ campo: `limites.${p.chave}`, mensagem: p.mensagem });
  for (const chave of CHAVES_DE_LIMITE_OBRIGATORIAS) {
    if (!(chave in def.limites)) problemas.push({ campo: `limites.${chave}`, mensagem: 'Defina este limite.' });
  }

  // regras protegidas
  if (def.regrasProtegidas.length > MAXIMO_REGRAS) problemas.push({ campo: 'regrasProtegidas', mensagem: `Use no máximo ${MAXIMO_REGRAS} regras.` });
  const vistos = new Set<string>();
  def.regrasProtegidas.forEach((r, i) => {
    if (!ID_REGRA.test(r.id)) problemas.push({ campo: `regrasProtegidas.${i}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(r.id)) problemas.push({ campo: `regrasProtegidas.${i}.id`, mensagem: 'Já existe uma regra com este id.' });
    vistos.add(r.id);
    if (r.texto.trim().length === 0 || r.texto.length > MAXIMO_TEXTO_REGRA) {
      problemas.push({ campo: `regrasProtegidas.${i}.texto`, mensagem: `Use de 1 a ${MAXIMO_TEXTO_REGRA} caracteres.` });
    }
  });
  for (const id of IDS_REGRAS_PADRAO) {
    if (!vistos.has(id)) problemas.push({ campo: 'regrasProtegidas', mensagem: `A regra protegida padrão "${id}" não pode ser removida.` });
  }

  // padroes: todas as folhas do rascunho, dentro dos tipos e limites do próprio perfil.
  for (const campo of CAMPOS_DE_CONFIG) {
    const valor = lerFolha(def.padroes, campo);
    if (valor === undefined) {
      problemas.push({ campo: `padroes.${campo}`, mensagem: 'Informe o valor padrão deste campo.' });
      continue;
    }
    const violacao = validarValorCampo(campo, valor, def.limites);
    if (violacao) {
      problemas.push({
        campo: `padroes.${campo}`,
        mensagem: violacao.motivo === 'LIMITE_EXCEDIDO' ? `Passa do limite de ${violacao.limite} caracteres do perfil.` : 'Valor inválido para este campo.',
      });
    }
  }
  return problemas;
}
