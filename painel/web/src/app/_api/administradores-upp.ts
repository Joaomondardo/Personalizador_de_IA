// Quem tem acesso a conta Upp (P9; DEV-361, P13): /upp-admins, so MASTER. Administrador e equipe tem cada um a sua rota de dar e de tirar. Formato do ADR docs/arquitetura/sessao-administrativa-e-papel-master.md, secao 5.6,
// conferido contra painel/api/src/modulos/acesso/presentation (controller e schema zod). O responsavel nunca vai no corpo: a API o tira da sessao.
import { api } from '@/lib/api';

/** MASTER = administrador; UPP = equipe. Uma pessoa tem um so. */
export type AcessoUpp = 'MASTER' | 'UPP';

export const ROTULO_ACESSO_UPP: Record<AcessoUpp, string> = { MASTER: 'Administrador', UPP: 'Equipe' };

/** Concessao vigente. `concedidoPorOperador` (R-B5) decide a origem: verdadeiro = instalacao ou quebra de vidro, nunca pelo texto do nome. */
export interface AdministradorUpp {
  pessoaId: string;
  pessoaRotulo: string;
  papel: AcessoUpp;
  concedidoEm: string;
  concedidoPorNome: string;
  concedidoPorOperador: boolean;
}

/** 201 de POST /upp-admins e /upp-admins/team: o item sem `concedidoPorOperador` (a API nao o envia na concessao pela tela). */
export type AdministradorConcedido = Omit<AdministradorUpp, 'concedidoPorOperador'>;

export interface RegistroHistoricoAdmin {
  acao: 'CONCEDER' | 'REVOGAR';
  papel: AcessoUpp;
  pessoaId: string;
  pessoaRotulo: string | null;
  responsavelNome: string;
  porOperador: boolean;
  motivo: string;
  criadoEm: string;
}

export interface PaginaHistoricoAdmin {
  itens: RegistroHistoricoAdmin[];
  proximoCursor: string | null;
}

/** Conferencia previa, parecida com a do schema da API (zod strict; a API conta caracteres Unicode e recusa mais casos). Evita ida e volta; a API continua sendo quem decide e o erro volta junto do campo. */
export const PADRAO_PESSOA_ID = /^[!-{}~]{1,64}$/;
export const ROTULO_MIN = 3;
export const ROTULO_MAX = 80;
export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 500;
// eslint-disable-next-line no-control-regex
export const TEM_CONTROLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/** O papel nunca vai no corpo: quem decide e a rota. */
const ROTA_DO_ACESSO: Record<AcessoUpp, string> = { MASTER: '/upp-admins', UPP: '/upp-admins/team' };

export const administradoresUppApi = {
  listar: (sinal?: AbortSignal) => api.get<{ itens: AdministradorUpp[] }>('/upp-admins', { sinal }),
  historico: (cursor?: string | null, sinal?: AbortSignal) => api.get<PaginaHistoricoAdmin>('/upp-admins/history', { consulta: { cursor: cursor ?? undefined }, sinal }),
  conceder: (acesso: AcessoUpp, corpo: { pessoaId: string; pessoaRotulo: string; motivo: string }) => api.post<AdministradorConcedido>(ROTA_DO_ACESSO[acesso], corpo),
  revogar: (acesso: AcessoUpp, corpo: { pessoaId: string; motivo: string }) => api.post<void>(`${ROTA_DO_ACESSO[acesso]}/revoke`, corpo),
};

/** Texto de cada recusa de negocio da API, por codigo. Codigo desconhecido cai na mensagem da propria API (ja em pt-BR). */
export function textoDeRecusaAdmin(status: number, codigo: string): string | null {
  switch (codigo) {
    case 'MASTER_JA_CONCEDIDO':
      return 'Esta pessoa já é administradora. A lista foi atualizada.';
    case 'MASTER_NAO_CONCEDIDO':
      return 'Esta pessoa não é mais administradora. A lista foi atualizada.';
    case 'EQUIPE_JA_CONCEDIDA':
      return 'Esta pessoa já tem o acesso de equipe. Para trocar, revogue o acesso dela antes. A lista foi atualizada.';
    case 'EQUIPE_NAO_CONCEDIDA':
      return 'Esta pessoa não tem mais o acesso de equipe. A lista foi atualizada.';
    case 'ULTIMO_MASTER':
      return 'Esta é a última pessoa administradora. A Upp precisa ter pelo menos uma, então nada foi alterado. Conceda o acesso a outra pessoa antes de revogar este.';
    case 'RESPONSAVEL_NAO_MASTER':
    case 'RESPONSAVEL_RESERVADO':
    case 'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO':
      return 'Seu acesso de administrador não permite esta alteração. Recarregue a página; se continuar, fale com quem instala o painel.';
    case 'PESSOA_ID_RESERVADO':
      return 'Este identificador é reservado e não pode receber acesso.';
    case 'MUITAS_REVOGACOES':
      return 'Muitas revogações em pouco tempo. Por segurança, o limite é de 3 revogações de outros administradores por hora, então a espera pode chegar a 1 hora. Tente de novo mais tarde.';
    case 'SESSAO_INDISPONIVEL':
      return 'Não foi possível conferir a lista de administradores agora. Nada foi alterado. Tente de novo em instantes.';
    default:
      break;
  }
  if (status === 429) return 'Muitas tentativas em pouco tempo. Aguarde um pouco e tente de novo.';
  if (status === 503) return 'O serviço está indisponível agora. Nada foi alterado. Tente de novo em instantes.';
  if (status === 403) return 'Seu acesso de administrador não permite esta alteração.';
  return null;
}
