// Tipos e regras do chat "Testar base" (pergunta do gestor a uma base de conhecimento, sem agente). Sem I/O.
export const PERGUNTA_BASE_MAX = 500;
/** Perguntas por minuto por usuário (janela deslizante em memória, por processo). */
export const LIMITE_PERGUNTAS_POR_MINUTO = 10;
export const JANELA_PERGUNTAS_MS = 60_000;
/** Perguntas ao mesmo tempo por empresa, por processo (contador próprio, separado do chat do agente). */
export const LIMITE_TESTES_BASE_SIMULTANEOS = 2;
/** Cota diária de perguntas por empresa quando `settings.teste.cota_diaria_perguntas_base` não existe. */
export const COTA_DIARIA_BASE_PADRAO = 100;
/** Cota diária da equipe Upp em cada empresa, separada da do cliente (João, 21/12/2026). Fixa: a linha de `settings` muda só a do cliente. */
export const COTA_DIARIA_BASE_UPP = 100;
export const CHAVE_COTA_DIARIA_BASE = 'teste.cota_diaria_perguntas_base';
/** Teto do texto visível da resposta (o motor aceita até 800; o prompt pede até 800 caracteres). */
export const LIMITE_TOKENS_RESPOSTA_BASE = 400;

export type MotivoIndisponivel = 'SEM_ITENS_PRONTOS' | 'SEM_PROVEDOR' | 'REPROCESSAR';

export interface ProvedorDoTesteBase {
  nome: string;
  modelo: string;
}

/** `GET /knowledge-bases/:id/test`: sem IA e sem custo. */
export interface EstadoTesteBase {
  disponivel: boolean;
  motivo: MotivoIndisponivel | null;
  arquivada: boolean;
  itens: { prontos: number; processando: number; comErro: number };
  provedor: ProvedorDoTesteBase | null;
  limiteDiario: number;
  restanteHoje: number;
}

export interface TrechoTesteBase {
  /** `null` se o motor não soube ligar o trecho a um item. */
  itemId: string | null;
  nome: string;
  tipo: 'documento' | 'link' | 'faq';
  texto: string;
  /** 0 a 1. */
  similaridade: number;
  /** Rótulo da semelhança pela escala do modelo de embedding (valores PROVISÓRIOS, calibrar com o modelo real). O painel não repete corte nem faixa. */
  faixa: 'alta' | 'media' | 'baixa';
  /** `false` = abaixo do corte do modelo de embedding: não foi ao modelo de resposta. */
  usado: boolean;
}

/** `POST /knowledge-bases/:id/test/questions` (200). Nada disto é gravado: a conversa vive só na tela. */
export interface ResultadoTesteBase {
  encontrou: boolean;
  resposta: string;
  trechos: TrechoTesteBase[];
  modelo: { provedor: string; resposta: string | null; embedding: string | null };
  consumo: { tokensEntrada: number; tokensSaida: number; chamadasModelo: number; duracaoMs: number };
  demonstracao: boolean;
  restanteHoje: number;
}

/** Por que o teste não está disponível agora (primeira condição que vale); `null` = disponível. */
export function motivoIndisponivel(
  estado: { revisaoAtualId: string | null; modeloEmbedding: string | null; itens: { prontos: number } },
  provedor: { tipo: 'openai' | 'demonstracao' } | null,
): MotivoIndisponivel | null {
  if (!estado.revisaoAtualId || estado.itens.prontos === 0) return 'SEM_ITENS_PRONTOS';
  if (!provedor) return 'SEM_PROVEDOR';
  // O embedding de demonstração roda em qualquer lugar; o da OpenAI precisa de chave (o provedor de demonstração não tem).
  if (provedor.tipo === 'demonstracao' && estado.modeloEmbedding !== 'demo-hash-v1') return 'REPROCESSAR';
  return null;
}
