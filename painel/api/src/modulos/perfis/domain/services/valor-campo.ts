import {
  type CampoPermissao,
  type DefCampo,
  DEFINICAO_CAMPOS,
  LIMITE_ITEM_LISTA_PADRAO,
  LIMITE_TEXTO_PADRAO,
  MAXIMO_ATRASO_SEGUNDOS,
  MAXIMO_BASES,
  MAXIMO_CARACTERES_ENTRADA_CONFIG_ACOES,
  MAXIMO_ENTRADAS_CONFIG_ACOES,
  MAXIMO_ITENS_LISTA,
  MAXIMO_RESPOSTAS,
  MAXIMO_TETO_TOKENS,
  LIMITE_FIXO_TEXTO,
  TETO_TEXTO_LONGO,
} from '../campos';
import { MAXIMO_OPCOES_PERGUNTA } from '../catalogo';
import { MAX_LIMITE_TOKENS_RESPOSTA, MIN_LIMITE_TOKENS_RESPOSTA } from '../../../../compartilhado/domain/formatacao-mensagem';
import { formatoConfigAcaoValido } from '../../../../compartilhado/domain/config-acoes';
import { condutaValida } from '../../../../compartilhado/domain/regras-conduta';
import { tamanhoEmCodePoints } from '../../../../compartilhado/domain/assinatura';
import type { ViolacaoPatch } from '../perfil';


type Registro = Record<string, unknown>;

const ehRegistro = (v: unknown): v is Registro => typeof v === 'object' && v !== null && !Array.isArray(v);
const ehInteiro = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Máximo de caracteres de um campo de texto: o do perfil ou o padrão do domínio. */
export function limiteDoCampo(limites: Record<string, number>, campo: CampoPermissao): number {
  const fixo = LIMITE_FIXO_TEXTO[campo];
  if (fixo !== undefined) return fixo;
  const teto = TETO_TEXTO_LONGO[campo];
  const configurado = limites[campo];
  if (typeof configurado === 'number' && configurado > 0) return teto ? Math.min(configurado, teto) : configurado;
  return teto ?? (DEFINICAO_CAMPOS[campo].tipo === 'lista-texto' ? LIMITE_ITEM_LISTA_PADRAO : LIMITE_TEXTO_PADRAO);
}

const tipoInvalido = (campo: string): ViolacaoPatch => ({ campo, motivo: 'TIPO_INVALIDO' });
const excedido = (campo: string, limite: number): ViolacaoPatch => ({ campo, motivo: 'LIMITE_EXCEDIDO', limite });

/**
 * Confere o tipo básico e os limites de caracteres do valor de uma folha. Texto e cada item de
 * lista usam o limite do perfil; `ia.instrucoes` limita o `texto`. Devolve `null` se o valor serve.
 * Vale para todos os papéis: a Upp é isenta de permissão, não de limite.
 */
export function validarValorCampo(
  campo: CampoPermissao,
  valor: unknown,
  limites: Record<string, number>,
): ViolacaoPatch | null {
  const def: DefCampo = DEFINICAO_CAMPOS[campo];
  switch (def.tipo) {
    case 'texto': {
      if (typeof valor !== 'string') return tipoInvalido(campo);
      const limite = limiteDoCampo(limites, campo);
      // Limite fixo (saudação e encerramento): conta o texto como escrito, com os marcadores, em caracteres (code points), sem os
      // espaços das pontas, que o servidor descarta ao gravar (João, 18/12).
      if (LIMITE_FIXO_TEXTO[campo] !== undefined) return tamanhoEmCodePoints(valor.trim()) > limite ? excedido(campo, limite) : null;
      // Texto longo conta sem os espaços das pontas, que o servidor também descarta ao gravar.
      return (TETO_TEXTO_LONGO[campo] ? tamanhoEmCodePoints(valor.trim()) : valor.length) > limite ? excedido(campo, limite) : null;
    }
    case 'lista-texto': {
      if (!Array.isArray(valor) || valor.length > MAXIMO_ITENS_LISTA) return tipoInvalido(campo);
      const limite = limiteDoCampo(limites, campo);
      for (const item of valor) {
        if (typeof item !== 'string') return tipoInvalido(campo);
        if (item.length > limite) return excedido(campo, limite);
      }
      return null;
    }
    case 'enum': {
      if (valor === null) return def.anulavel ? null : tipoInvalido(campo);
      return typeof valor === 'string' && def.valores.includes(valor) ? null : tipoInvalido(campo);
    }
    case 'booleano':
      return typeof valor === 'boolean' ? null : tipoInvalido(campo);
    case 'identificador': {
      if (valor === null) return def.anulavel ? null : tipoInvalido(campo);
      if (typeof valor !== 'string' || valor.length === 0) return tipoInvalido(campo);
      return valor.length > def.max ? excedido(campo, def.max) : null;
    }
    case 'habilidades': {
      if (!Array.isArray(valor) || valor.length > MAXIMO_ITENS_LISTA) return tipoInvalido(campo);
      return valor.every((k) => typeof k === 'string' && k.length > 0 && k.length <= 60) ? null : tipoInvalido(campo);
    }
    case 'instrucoes': {
      if (!ehRegistro(valor) || typeof valor.ativas !== 'boolean' || typeof valor.texto !== 'string') return tipoInvalido(campo);
      const limite = limiteDoCampo(limites, campo);
      return valor.texto.length > limite ? excedido(campo, limite) : null;
    }
    case 'teto-tokens': {
      if (!ehRegistro(valor) || typeof valor.ativo !== 'boolean') return tipoInvalido(campo);
      return ehInteiro(valor.valor) && valor.valor >= 1 && valor.valor <= MAXIMO_TETO_TOKENS ? null : tipoInvalido(campo);
    }
    case 'limite-tokens': {
      if (!ehRegistro(valor) || typeof valor.ativo !== 'boolean') return tipoInvalido(campo);
      // O valor só é conferido quando o limite está ligado: desligado, qualquer inteiro guardado é ignorado.
      if (!valor.ativo) return ehInteiro(valor.valor) || valor.valor === undefined ? null : tipoInvalido(campo);
      return ehInteiro(valor.valor) && valor.valor >= MIN_LIMITE_TOKENS_RESPOSTA && valor.valor <= MAX_LIMITE_TOKENS_RESPOSTA ? null : tipoInvalido(campo);
    }
    case 'envio': {
      if (!ehRegistro(valor) || (valor.modo !== 'imediato' && valor.modo !== 'atraso')) return tipoInvalido(campo);
      return ehInteiro(valor.atrasoSegundos) && valor.atrasoSegundos >= 0 && valor.atrasoSegundos <= MAXIMO_ATRASO_SEGUNDOS
        ? null
        : tipoInvalido(campo);
    }
    case 'conduta':
      return condutaValida(valor) ? null : tipoInvalido(campo);
    case 'temperatura': {
      if (valor === null) return null;
      const ok = typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 && valor <= 1 && Math.abs(valor * 10 - Math.round(valor * 10)) < 1e-9;
      return ok ? null : tipoInvalido(campo);
    }
    case 'respostas': {
      // Só o formato: objeto de até 10 respostas, cada uma texto, número, sim/não, lista de textos (várias opções, até 10) ou nulo (o tipo
      // certo de cada pergunta é conferido depois, por pergunta). Limite, opções e máximo de cada pergunta: PoliticaCampos.
      if (!ehRegistro(valor) || Object.keys(valor).length > MAXIMO_RESPOSTAS) return tipoInvalido(campo);
      // A lista leva os ids das opções marcadas e, quando a pergunta permite, o "Outro" (`outro:<texto>`): uma a mais que as opções.
      const lista = (v: unknown) => Array.isArray(v) && v.length <= MAXIMO_OPCOES_PERGUNTA + 1 && v.every((x) => typeof x === 'string');
      return Object.entries(valor).every(([id, v]) => id.length > 0 && id.length <= 40 && (v === null || typeof v === 'boolean' || typeof v === 'string' || typeof v === 'number' || lista(v))) ? null : tipoInvalido(campo);
    }
    case 'bases':
      // Vínculos de base: formato e existência são do módulo conhecimento/agentes; aqui só o teto.
      return Array.isArray(valor) && valor.length <= MAXIMO_BASES ? null : tipoInvalido(campo);
  }
}

const CHAVE_HABILIDADE = /^[a-z][a-z0-9_]{0,59}$/;

/**
 * Formato genérico de `habilidades.acoes`: objeto de no máximo 20 entradas, chave no formato de habilidade (snake_case), cada valor um
 * objeto de até 40000 caracteres em JSON. As ações de atendimento têm esquema próprio (`config-acoes.ts`); as demais valem só o formato genérico.
 */
export function validarConfigAcoes(campo: string, valor: unknown): ViolacaoPatch | null {
  if (!ehRegistro(valor)) return tipoInvalido(campo);
  const entradas = Object.entries(valor);
  if (entradas.length > MAXIMO_ENTRADAS_CONFIG_ACOES) return tipoInvalido(campo);
  for (const [chave, conteudo] of entradas) {
    if (!CHAVE_HABILIDADE.test(chave) || !ehRegistro(conteudo)) return tipoInvalido(campo);
    if (JSON.stringify(conteudo).length > MAXIMO_CARACTERES_ENTRADA_CONFIG_ACOES) return excedido(campo, MAXIMO_CARACTERES_ENTRADA_CONFIG_ACOES);
    // Habilidade com esquema próprio (transferir, concluir, atualizar contato): o formato precisa conferir (a completude é da publicação).
    if (!formatoConfigAcaoValido(chave, conteudo)) return tipoInvalido(campo);
  }
  return null;
}
