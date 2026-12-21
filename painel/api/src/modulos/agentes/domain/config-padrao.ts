import { condutaPadrao } from '../../../compartilhado/domain/regras-conduta';
import { LIMITE_TOKENS_RESPOSTA_PADRAO } from '../../../compartilhado/domain/formatacao-mensagem';
import { sugerir } from '../../../compartilhado/domain/sugestoes-tom';
import { TOM_PADRAO } from '../../../compartilhado/domain/tons';
import type { ConfigAgente } from './config-agente';
import { moverDetalhesDoObjetivo } from './detalhes-do-objetivo';

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function configVazia(): ConfigAgente {
  // Saudação e encerramento nascem com a sugestão do tom padrão, com os marcadores intactos (SAU-2; textos PENDENTES da Upp, TOM-3).
  const sugestao = sugerir(TOM_PADRAO);
  return {
    identidade: { nome: '', assinar: false, saudacao: sugestao.saudacao, encerramento: sugestao.encerramento },
    tom: { preset: TOM_PADRAO },
    objetivo: { id: null, respostas: {} },
    formatacao: { modelo: null, instrucoes: { ativas: false, texto: '' }, limiteTokens: { ativo: false, valor: LIMITE_TOKENS_RESPOSTA_PADRAO } },
    habilidades: { ativas: [] },
    regras: { cliente: [], conduta: condutaPadrao(), temasEvitar: [], informacoesMencionar: [] },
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
    // Horário da equipe (DEV-364): vazio até o cliente cadastrar. Sem faixas, o agente atende e transfere como sempre, sem aviso.
    horarios: { faixas: [], mensagemFora: '' },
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
  // `objetivo.descricao` saiu (Frente P): o texto de rascunho ou versão antiga vira a primeira regra do cliente.
  const config = mesclar(configVazia(), moverDetalhesDoObjetivo(bruto));
  // `comportamento` saiu (DEV-364, P17): rascunho ou versão de antes da mudança chega aqui com ele, e ele não vai mais a lugar nenhum.
  delete (config as unknown as Record<string, unknown>).comportamento;
  return config;
}

export function clonarJson<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}
