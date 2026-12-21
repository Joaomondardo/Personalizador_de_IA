import type { ConfigAgente, ManifestoExecucao } from './config-agente';

export type StatusAgente = 'RASCUNHO' | 'PUBLICADO' | 'ARQUIVADO';

export type MotivoPendencia =
  | 'PROVEDOR_INDISPONIVEL'
  | 'PROVEDOR_SEM_CHAVE'
  | 'MODELO_INDISPONIVEL'
  | 'ESFORCO_INCOMPATIVEL'
  | 'FORMATACAO_MODELO_OBRIGATORIO'
  | 'FORMATACAO_MODELO_INDISPONIVEL'
  | 'HABILIDADE_INDISPONIVEL'
  | 'BASE_INDISPONIVEL';

/** Opção do rascunho que deixou de existir ou de ser liberada (spec 3.1). Bloqueia teste e publicação. */
export interface PendenciaOpcao {
  campo: string;
  motivo: MotivoPendencia;
  /** Quando o campo é uma lista, o item afetado (chave da habilidade, id da base). */
  referencia?: string;
}

/** Resultado de compilar o rascunho: o que `teste` grava em test_snapshots e `agentes` grava ao publicar. */
export interface SnapshotCompilado {
  agenteId: string;
  tenantId: string;
  perfilId: string;
  /** Hash do texto compilado (prompt, manifesto e config): identifica o snapshot do teste e a versão publicada. Não decide teste válido nem aviso: isso é da `identidade`. */
  hash: string;
  /** Identidade de comportamento (entradas do compilador + versão do formato): decide teste válido, aviso de prompt desatualizado e Publicar. */
  identidade: string;
  config: ConfigAgente;
  promptCompilado: string;
  execucao: ManifestoExecucao;
  pendencias: PendenciaOpcao[];
}

export interface VersaoPublicada {
  versaoId: string;
  numero: number;
  agenteId: string;
  tenantId: string;
  hash: string;
  config: ConfigAgente;
  promptCompilado: string;
  execucao: ManifestoExecucao;
  /**
   * Texto padrão ATUAL de mensagem de problema do modelo (perfil) do agente, sem espaços nas pontas; nulo se o modelo não tem texto ou não
   * está disponível para a empresa. Não faz parte da versão (que não muda): o atendimento usa só quando a mensagem da versão está vazia.
   */
  problemaPadraoDoModelo?: string | null;
}

/** Resultado da resolução do webhook por agente (`POST /webhooks/agent/:webhookId`). */
export interface AgenteResolvido {
  agenteId: string;
  tenantId: string;
  status: StatusAgente;
  /** Só um agente PUBLICADO responde conversas reais. */
  versaoPublicadaId: string | null;
  /** Canal do agente (o Uppchannel por padrão; `simulado` só em demonstração). */
  canalTipo: string;
}

/** O que quem trata falhas de mensagem precisa saber do agente. Nunca traz o endereço do webhook (ele é a credencial). */
export interface ResumoAgente {
  agenteId: string;
  nome: string;
  status: StatusAgente;
  /** Só um agente PUBLICADO com versão publicada responde conversas reais. */
  versaoPublicadaId: string | null;
  /** Quando o endereço atual do webhook foi gerado; `null` se o webhook foi revogado ou nunca existiu. */
  webhookGeradoEm: Date | null;
}

export type ModoSnapshot = 'producao' | 'teste';

/** O que o gateway de ações precisa do snapshot: habilidades liberadas. */
export interface SnapshotAcao {
  snapshotId: string;
  modo: ModoSnapshot;
  tenantId: string;
  agenteId: string;
  /** Canal do agente (ex.: o do Uppchannel). Sempre preenchido em produção; opcional no tipo para não quebrar quem monta snapshots (testes). */
  canalTipo?: string;
  habilidades: string[];
  /** Nome do agente (já limpo) que assina as mensagens fixas; `null` sem assinatura. */
  assinatura: string | null;
  /** `config.habilidades.acoes` da versão congelada (uma entrada por chave de habilidade); `{}` quando não há. Mesmo formato em produção e no teste. */
  configAcoes: Record<string, Record<string, unknown>>;
  /** `config.objetivo.respostas` da versão congelada: as respostas do cliente às perguntas do objetivo. Pode ter dado pessoal: não registrar em log. */
  respostas?: Record<string, unknown>;
}
