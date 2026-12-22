import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/** Um atendimento da lista do canal, só com o que os números precisam. Contato, telefone, endereço da conversa e texto nunca saem do adaptador. */
export interface AtendimentoDoCanal {
  id: string;
  /** Valor cru do canal (`PENDING`, `IN_PROGRESS`, `STARTED`, `COMPLETED` ou um que o painel não conhece). */
  status: string;
  criadoEm: Date;
  iniciadoEm: Date | null;
  /** Nulo = não terminou. */
  terminadoEm: Date | null;
  primeiraRespostaEm: Date | null;
  ultimaInteracaoEm: Date | null;
  atualizadoEm: Date | null;
  /** Vazio = sem equipe, sem atendente, sem canal. */
  equipeId: string;
  atendenteId: string;
  canalId: string;
  temRobo: boolean;
  origem: string;
  tipo: string;
  naoLidas: number;
}

export interface ConsultaAtendimentos {
  /** A partir de 1. A página tem até 100 atendimentos, do criado há mais tempo para o mais novo. */
  pagina: number;
  status?: 'PENDING' | 'IN_PROGRESS' | 'STARTED';
  criadoDepois?: Date;
  criadoAntes?: Date;
}

export type PaginaAtendimentos =
  | { ok: true; itens: AtendimentoDoCanal[]; temMais: boolean }
  /** `motivo`: código curto, nunca o token nem o corpo (`tempo_esgotado`, `sem_resposta`, `http_<n>`, `token_invalido`, `filtro_ignorado`, `formato_inesperado`). */
  | { ok: false; motivo: string };

/** Lê páginas com o token já aberto. Nunca lança: a falha vem no resultado. Respeita UPPCHANNEL_RPS, somado ao envio. */
export interface LeitorAtendimentos {
  listar(consulta: ConsultaAtendimentos): Promise<PaginaAtendimentos>;
}

/** Lista de atendimentos da empresa do contexto. Em demonstração os atendimentos são fictícios e nada sai para a rede. */
export interface AtendimentosCanalApi {
  /** `null` = a empresa não tem token do canal gravado. */
  abrir(ctx: ContextoAcesso): Promise<LeitorAtendimentos | null>;
}

export const AtendimentosCanalApi = Symbol('AtendimentosCanalApi');
