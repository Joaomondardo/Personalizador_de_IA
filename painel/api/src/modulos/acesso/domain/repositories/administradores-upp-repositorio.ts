import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { ConcessaoDaPessoa, PapelConcedido } from '../services/papel-da-sessao';

export type AcaoLivro = 'CONCEDER' | 'REVOGAR';

/** Linha nova do livro. `ordem` e `criado_em` NUNCA são enviados: o gatilho os atribui depois da trava (C1). */
export interface NovaLinhaLivro {
  pessoaId: string;
  /** Obrigatório na concessão; nulo na revogação. */
  pessoaRotulo: string | null;
  acao: AcaoLivro;
  papel: PapelConcedido;
  /** Ator do MASTER responsável (uuid). Sempre preenchido pela API: linha sem responsável é só do bootstrap e da quebra de vidro. */
  responsavelId: string;
  /** `pessoaId` do responsável, da sessão assinada validada. */
  responsavelPessoaId: string;
  /** Nome do responsável, do livro (nunca do link). */
  responsavel: string;
  motivo: string;
}

/** Quem tem acesso hoje à conta Upp: administrador ou equipe, no mesmo cadastro. */
export interface AdministradorVigente {
  pessoaId: string;
  pessoaRotulo: string;
  papel: PapelConcedido;
  concedidoEm: Date;
  concedidoPorNome: string;
  /** R-B5: decidido só por `responsavel_pessoa_id IS NULL` (operador = bootstrap ou quebra de vidro), nunca pelo texto. */
  concedidoPorOperador: boolean;
}

export interface LinhaHistorico {
  acao: AcaoLivro;
  papel: PapelConcedido;
  pessoaId: string;
  pessoaRotulo: string | null;
  responsavelNome: string;
  /** R-B5: só `responsavel_pessoa_id IS NULL`. */
  porOperador: boolean;
  motivo: string;
  criadoEm: Date;
}

export interface PaginaHistorico {
  itens: LinhaHistorico[];
  proximoCursor: string | null;
}

/**
 * Porta do livro de papéis da conta Upp (`upp_role_grants`). Só `acesso` a usa.
 * As recusas do gatilho do banco voltam como erros de aplicação já traduzidos (nunca o texto cru do banco).
 */
export interface AdministradoresUppRepositorio {
  /**
   * Estado da pessoa no livro, em `ContextoAcesso.sistema`. Escopo diferente de `global` na mesma consulta ou erro de leitura
   * lança `ErroIndisponivel('SESSAO_INDISPONIVEL')`: "zero linhas" nunca vira "sem concessão" (R-B1).
   */
  estadoDaPessoa(ctx: ContextoAcesso, pessoaId: string): Promise<ConcessaoDaPessoa>;
  /** Acessos vigentes efetivos (`upp_acessos_vigentes_efetivos()`): administradores e depois a equipe, do mais antigo ao mais novo. */
  listarVigentes(ctx: ContextoAcesso): Promise<AdministradorVigente[]>;
  /** Mais novo primeiro. */
  historico(ctx: ContextoAcesso, limite: number, cursor?: string): Promise<PaginaHistorico>;
  /**
   * Insere uma linha. Define `lock_timeout` e `statement_timeout` da transação (R-B2). Traduz o gatilho (R-B3):
   * `ErroConflito` para `MASTER_JA_CONCEDIDO`, `MASTER_NAO_CONCEDIDO`, `EQUIPE_JA_CONCEDIDA`, `EQUIPE_NAO_CONCEDIDA`, `ULTIMO_MASTER`; `ErroProibido` para `RESPONSAVEL_NAO_MASTER`,
   * `RESPONSAVEL_RESERVADO` e `QUEBRA_DE_VIDRO_OPERADOR_INVALIDO`; `ErroIndisponivel` para `UPP_ROLE_GRANTS_ISOLAMENTO` e tempo esgotado.
   */
  registrar(ctx: ContextoAcesso, linha: NovaLinhaLivro, t: TransacaoCtx): Promise<void>;
  /** `upp_aceita_pessoas_ficticias()`, lido em `ContextoAcesso.sistema` (R-B4: a API em produção recusa subir com `true`). */
  sinalDePessoasFicticias(ctx: ContextoAcesso): Promise<boolean>;
}

export const ADMINISTRADORES_UPP_REPOSITORIO = Symbol('ADMINISTRADORES_UPP_REPOSITORIO');
