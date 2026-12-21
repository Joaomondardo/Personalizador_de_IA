import type { CategoriaAtendimento } from '../atendimento';

export interface SaidaParaDecidir {
  status: 'ok' | 'falha';
  resposta: string;
  encerramento: 'transferido' | 'concluido' | 'nao_confirmado' | 'falhou_apos_despedida' | null;
  codigoFalha: string | null;
  /** Mensagens validadas pelo adaptador do motor (1 a 6); ausente/nulo = uma mensagem só. */
  mensagens?: string[] | null;
}

export interface ConfigParaDecidir {
  problemas: { mensagem: string };
  envio: { modo: 'imediato' | 'atraso'; atrasoSegundos: number };
  /**
   * Texto padrão ATUAL de mensagem de problema do modelo (perfil) do agente. Só é usado quando a mensagem da versão publicada está vazia
   * (agentes publicados antes do PR #50). Nulo ou ausente: o modelo não tem texto padrão e vale MENSAGEM_PROBLEMA_FIXA.
   */
  problemaPadraoDoModelo?: string | null;
}

/** De onde veio o texto da mensagem de problemas: da versão publicada, do modelo do agente ou o texto fixo. */
export type OrigemTextoProblema = 'agente' | 'padrao_do_modelo' | 'texto_fixo';

/**
 * PROPOSTA (texto para a Upp ajustar): último recurso quando a versão publicada e o modelo do agente não têm mensagem de problema.
 * Curto e neutro: não promete retorno de uma pessoa nem prazo, porque nada garante que haverá.
 */
export const MENSAGEM_PROBLEMA_FIXA = 'Desculpe, não consegui responder agora. Pode tentar de novo em alguns minutos?';

/** O que enviar ao contato e o que fazer depois (spec 6.7). `texto = null` não envia nada. */
export interface DecisaoEnvio {
  categoria: CategoriaAtendimento;
  texto: string | null;
  atrasoSegundos: number;
  /** Só `respondido` e `encerrado` com mais de uma mensagem formatada; ausente = uma mensagem só (`texto`). */
  partes?: string[];
  /** Só quando o texto é a mensagem de problemas: de onde ele veio (vai para a auditoria do atendimento, sem o texto). */
  origemTextoProblema?: OrigemTextoProblema;
}

/** Teto do atraso de digitação por mensagem; valores antigos maiores, já gravados, são limitados aqui. */
export const ATRASO_MAXIMO_POR_MENSAGEM_S = 30;

const textoOuNulo = (t: string): string | null => (t.trim() ? t : null);

/**
 * Mensagem de problemas (PROPOSTA de regra, a Upp ajusta). A mensagem da versão publicada vale exatamente como está. Vazia ou só com espaços
 * (agente publicado antes do PR #50), vale o texto padrão atual do modelo do agente; sem ele, o texto fixo. Nunca fica sem nada: antes, a
 * mensagem vazia fazia o contato não receber resposta nenhuma quando o agente falhava. A versão publicada não muda.
 */
function problema(categoria: CategoriaAtendimento, c: ConfigParaDecidir): DecisaoEnvio {
  const propria = textoOuNulo(c.problemas.mensagem);
  if (propria) return { categoria, texto: propria, atrasoSegundos: 0, origemTextoProblema: 'agente' };
  const padrao = (c.problemaPadraoDoModelo ?? '').trim();
  if (padrao) return { categoria, texto: padrao, atrasoSegundos: 0, origemTextoProblema: 'padrao_do_modelo' };
  return { categoria, texto: MENSAGEM_PROBLEMA_FIXA, atrasoSegundos: 0, origemTextoProblema: 'texto_fixo' };
}

/**
 * Texto e partes do que o agente disse. Com formatação aplicada o envio usa o texto FORMATADO, igual ao chat de teste: uma mensagem
 * formatada vira o `texto` (parte única); duas ou mais viram `partes`. Sem mensagens válidas, vale a resposta original.
 */
function doAgente(s: SaidaParaDecidir, resposta: string): { texto: string; partes?: string[] } {
  const m = s.mensagens;
  if (!m || m.length < 1 || m.length > 6 || m.some((x) => !x.trim() || x.length > 4000)) return { texto: resposta };
  return m.length === 1 ? { texto: m[0]! } : { texto: resposta, partes: m };
}

/**
 * Regra única do pós-execução. Depois de transferir ou concluir com sucesso nada mais é enviado (decisão de 13/12/2026).
 * - encerramento que falhou DEPOIS da despedida: silêncio total, mesmo se a execução também falhou (o contato já se despediu e não pode
 *   saber da falha; o atendimento segue aberto e a Upp vê o caso pela auditoria). Categoria `acao_nao_confirmada`, sem texto;
 * - ação não confirmada: mensagem de problemas (a Upp verifica pela auditoria);
 * - falha: mensagem de problemas;
 * - encerramento bem-sucedido: silêncio (`encerrado`, sem texto);
 * - ok com resposta vazia e sem encerramento: tratado como falha;
 * - ok: envia a resposta; o atraso de `ia.envio` só vale quando o atendimento continua com o agente.
 */
export function decidirPosExecucao(s: SaidaParaDecidir, c: ConfigParaDecidir): DecisaoEnvio {
  if (s.encerramento === 'falhou_apos_despedida') return { categoria: 'acao_nao_confirmada', texto: null, atrasoSegundos: 0 };
  if (s.encerramento === 'nao_confirmado') return problema('acao_nao_confirmada', c);
  const encerrou = s.encerramento === 'transferido' || s.encerramento === 'concluido';
  // Encerramento bem-sucedido (a despedida já foi enviada pelo gateway, assinada): nada mais é enviado, nem a resposta final do modelo,
  // nem a mensagem de problemas se a execução falhou DEPOIS de encerrar (o atendimento já acabou).
  if (encerrou) return { categoria: 'encerrado', texto: null, atrasoSegundos: 0 };
  if (s.status === 'falha') return problema('falha', c);
  const resposta = textoOuNulo(s.resposta);
  if (!resposta) return problema('falha', c);
  const atraso = c.envio.modo === 'atraso' ? Math.min(Math.max(Math.trunc(c.envio.atrasoSegundos), 0), ATRASO_MAXIMO_POR_MENSAGEM_S) : 0;
  return { categoria: 'respondido', ...doAgente(s, s.resposta), atrasoSegundos: atraso };
}

/** Mensagem sem texto (áudio, imagem...): a fase 1 só trata texto. Padrão seguro: mensagem de problemas. */
export function decidirNaoTextual(c: ConfigParaDecidir): DecisaoEnvio {
  return problema('nao_textual', c);
}

/** Retry depois da execução sem estado gravado: não se sabe o que o motor fez. Não repete. */
export function decidirInterrompida(c: ConfigParaDecidir): DecisaoEnvio {
  return problema('execucao_interrompida', c);
}
