import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroIndisponivel, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  AdministradorVigente,
  AdministradoresUppRepositorio,
  LinhaHistorico,
  NovaLinhaLivro,
  PaginaHistorico,
} from '../../domain/repositories/administradores-upp-repositorio';
import type { ConcessaoDaPessoa, PapelConcedido } from '../../domain/services/papel-da-sessao';

/** R-B2: a trava global do livro espera pouco e a escrita não prende a conexão. Valores técnicos provisórios. */
export const LOCK_TIMEOUT_LIVRO = '5s';
export const STATEMENT_TIMEOUT_LIVRO = '10s';

const MENSAGEM_SESSAO_INDISPONIVEL = 'Não foi possível confirmar o seu acesso agora. Tente novamente em instantes.';
const SQLSTATE_TRAVA_INDISPONIVEL = '55P03';
const SQLSTATE_CANCELADA_POR_TEMPO = '57014';
const SQLSTATE_GATILHO = 'P0001';

/** Códigos do gatilho `upp_role_grants_conferir` (0001 e 0018). A mensagem do gatilho é só o código, sem pessoa_id. */
const CODIGOS_DO_GATILHO = [
  'MASTER_JA_CONCEDIDO',
  'MASTER_NAO_CONCEDIDO',
  'EQUIPE_JA_CONCEDIDA',
  'EQUIPE_NAO_CONCEDIDA',
  'ULTIMO_MASTER',
  'RESPONSAVEL_NAO_MASTER',
  'RESPONSAVEL_RESERVADO',
  'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO',
  'UPP_ROLE_GRANTS_ISOLAMENTO',
] as const;
type CodigoDoGatilho = (typeof CODIGOS_DO_GATILHO)[number];

/** Só o código fixo é extraído; o texto do erro (que pode ter DETAIL, parâmetros e SQL) nunca sai desta função (R-B3). */
export function codigoDoGatilho(erro: unknown): CodigoDoGatilho | undefined {
  // O gatilho levanta com SQLSTATE P0001 (RAISE EXCEPTION). Outro SQLSTATE detectável (ex.: 23514) nunca vira código do gatilho.
  const estado = sqlstateDe(erro);
  if (estado !== undefined && estado !== SQLSTATE_GATILHO) return undefined;
  const e = erro as { message?: unknown; meta?: { message?: unknown; db_error_message?: unknown } } | null;
  const texto = [e?.message, e?.meta?.message, e?.meta?.db_error_message].filter((x): x is string => typeof x === 'string').join(' ');
  return CODIGOS_DO_GATILHO.find((c) => new RegExp(`(^|[^A-Z0-9_])${c}($|[^A-Z0-9_])`).test(texto));
}

/** SQLSTATE vindo em `meta.code`, em `code` ou na mensagem (`code: "55P03"`). Códigos do Prisma (`P2010`) não contam; `P0001` (RAISE do gatilho) conta. */
export function sqlstateDe(erro: unknown): string | undefined {
  const e = erro as { code?: unknown; message?: unknown; meta?: { code?: unknown } } | null;
  const naMensagem = typeof e?.message === 'string' ? /code: "([0-9A-Z]{5})"/.exec(e.message)?.[1] : undefined;
  return [e?.meta?.code, e?.code, naMensagem].find((c): c is string => typeof c === 'string' && /^(?!P(?!0001$)\d{4}$)[0-9A-Z]{5}$/.test(c));
}

interface LinhaEstado {
  escopo: string | null;
  papel: string | null;
  revogacao_ms: number | null;
  rotulo: string | null;
}

@Injectable()
export class AdministradoresUppPrismaRepository implements AdministradoresUppRepositorio {
  private readonly log = new Logger(AdministradoresUppPrismaRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  async estadoDaPessoa(ctx: ContextoAcesso, pessoaId: string): Promise<ConcessaoDaPessoa> {
    try {
      // Uma consulta só: o escopo que o banco enxerga volta junto. Sob RLS, `painel_app` sem `app.escopo = 'global'` lê ZERO linhas, sem erro (R-B1).
      const [linha] = await this.prisma.executar(ctx, undefined, (tx) =>
        tx.$queryRaw<LinhaEstado[]>`
          SELECT app_escopo() AS escopo,
            (SELECT CASE WHEN g.acao = 'CONCEDER' THEN g.papel END FROM upp_role_grants g WHERE g.pessoa_id = ${pessoaId} ORDER BY g.ordem DESC LIMIT 1) AS papel,
            (SELECT (extract(epoch FROM max(g.criado_em)) * 1000)::float8 FROM upp_role_grants g WHERE g.pessoa_id = ${pessoaId} AND g.acao = 'REVOGAR') AS revogacao_ms,
            (SELECT g.pessoa_rotulo FROM upp_role_grants g WHERE g.pessoa_id = ${pessoaId} AND g.acao = 'CONCEDER' ORDER BY g.ordem DESC LIMIT 1) AS rotulo`,
      );
      if (!linha || linha.escopo !== 'global') throw new Error('escopo');
      return {
        papel: linha.papel === 'MASTER' || linha.papel === 'UPP' ? linha.papel : null,
        ultimaRevogacaoEmMs: linha.revogacao_ms === null ? null : Number(linha.revogacao_ms),
        rotulo: linha.rotulo,
      };
    } catch {
      // Nada do erro (nem o `pessoaId`) vai ao log. Fecha o acesso: 503, e o validador não grava no cache.
      this.log.error('Falha ao ler o livro de administradores da Upp; o acesso foi fechado.');
      throw new ErroIndisponivel(MENSAGEM_SESSAO_INDISPONIVEL, 'SESSAO_INDISPONIVEL');
    }
  }

  async listarVigentes(ctx: ContextoAcesso): Promise<AdministradorVigente[]> {
    const linhas = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.$queryRaw<Array<{ pessoa_id: string; papel: PapelConcedido; pessoa_rotulo: string | null; criado_em: Date; responsavel: string; por_operador: boolean }>>`
        SELECT g.pessoa_id, v.papel, g.pessoa_rotulo, g.criado_em, g.responsavel, (g.responsavel_pessoa_id IS NULL) AS por_operador
          FROM upp_acessos_vigentes_efetivos() v
          JOIN LATERAL (SELECT x.* FROM upp_role_grants x WHERE x.pessoa_id = v.pessoa_id AND x.acao = 'CONCEDER' ORDER BY x.ordem DESC LIMIT 1) g ON true
         ORDER BY (v.papel = 'MASTER') DESC, g.ordem`,
    );
    return linhas.map((l) => ({
      pessoaId: l.pessoa_id,
      pessoaRotulo: l.pessoa_rotulo ?? '',
      papel: l.papel,
      concedidoEm: l.criado_em,
      concedidoPorNome: l.responsavel,
      concedidoPorOperador: l.por_operador,
    }));
  }

  async historico(ctx: ContextoAcesso, limite: number, cursor?: string): Promise<PaginaHistorico> {
    let ordemMaxima: bigint | undefined;
    if (cursor !== undefined) {
      if (!/^\d{1,18}$/.test(cursor)) throw new ErroValidacao('Cursor inválido.', [{ campo: 'cursor', mensagem: 'Cursor inválido.' }]);
      ordemMaxima = BigInt(cursor);
    }
    const filtro = ordemMaxima === undefined ? Prisma.empty : Prisma.sql`WHERE g.ordem < ${ordemMaxima}`;
    const linhas = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.$queryRaw<Array<{ ordem: string; acao: 'CONCEDER' | 'REVOGAR'; papel: PapelConcedido; pessoa_id: string; pessoa_rotulo: string | null; responsavel: string; por_operador: boolean; motivo: string; criado_em: Date }>>`
        SELECT g.ordem::text AS ordem, g.acao, g.papel, g.pessoa_id,
               COALESCE(g.pessoa_rotulo, (SELECT c.pessoa_rotulo FROM upp_role_grants c WHERE c.pessoa_id = g.pessoa_id AND c.acao = 'CONCEDER' AND c.ordem < g.ordem ORDER BY c.ordem DESC LIMIT 1)) AS pessoa_rotulo,
               g.responsavel, (g.responsavel_pessoa_id IS NULL) AS por_operador, g.motivo, g.criado_em
          FROM upp_role_grants g
          ${filtro}
         ORDER BY g.ordem DESC
         LIMIT ${limite + 1}`,
    );
    const pagina = linhas.slice(0, limite);
    const itens: LinhaHistorico[] = pagina.map((l) => ({
      acao: l.acao,
      papel: l.papel,
      pessoaId: l.pessoa_id,
      pessoaRotulo: l.pessoa_rotulo,
      responsavelNome: l.responsavel,
      porOperador: l.por_operador,
      motivo: l.motivo,
      criadoEm: l.criado_em,
    }));
    return { itens, proximoCursor: linhas.length > limite ? (pagina[pagina.length - 1]?.ordem ?? null) : null };
  }

  async registrar(ctx: ContextoAcesso, linha: NovaLinhaLivro, t: TransacaoCtx): Promise<void> {
    await this.prisma.executar(ctx, t, async (tx) => {
      // R-B2: a trava global do livro nunca prende a conexão por muito tempo. `set_config(..., true)` vale só nesta transação.
      await tx.$executeRaw`SELECT set_config('lock_timeout', ${LOCK_TIMEOUT_LIVRO}, true), set_config('statement_timeout', ${STATEMENT_TIMEOUT_LIVRO}, true)`;
      try {
        // `ordem` e `criado_em` não são enviados: o gatilho os atribui depois da trava.
        await tx.uppRoleGrant.create({
          select: { id: true },
          data: {
            pessoaId: linha.pessoaId,
            pessoaRotulo: linha.pessoaRotulo,
            acao: linha.acao,
            papel: linha.papel,
            responsavelId: linha.responsavelId,
            responsavelPessoaId: linha.responsavelPessoaId,
            responsavel: linha.responsavel,
            motivo: linha.motivo,
          },
        });
      } catch (erro) {
        throw this.traduzir(erro);
      }
    });
  }

  async sinalDePessoasFicticias(ctx: ContextoAcesso): Promise<boolean> {
    const [linha] = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<{ v: boolean }>>`SELECT upp_aceita_pessoas_ficticias() AS v`);
    // Retorno nulo ou ausente não é "falso": só `false` explícito desliga o sinal (a API sobe fechada).
    return linha?.v !== false;
  }

  /** R-B3: traduz pelo código fixo. O `DETAIL`, o `meta` e a mensagem crus nunca vão a log nem a resposta. */
  private traduzir(erro: unknown): Error {
    const codigo = codigoDoGatilho(erro);
    switch (codigo) {
      case 'MASTER_JA_CONCEDIDO':
        return new ErroConflito('Esta pessoa já é MASTER.', codigo);
      case 'MASTER_NAO_CONCEDIDO':
        return new ErroConflito('Esta pessoa não é MASTER.', codigo);
      case 'EQUIPE_JA_CONCEDIDA':
        return new ErroConflito('Esta pessoa já tem o acesso de equipe. Tire esse acesso antes de dar outro.', codigo);
      case 'EQUIPE_NAO_CONCEDIDA':
        return new ErroConflito('Esta pessoa não tem o acesso de equipe.', codigo);
      case 'ULTIMO_MASTER':
        return new ErroConflito('Não é possível revogar o último MASTER. Conceda MASTER a outra pessoa antes.', codigo);
      case 'RESPONSAVEL_NAO_MASTER':
        return new ErroProibido('Só um MASTER vigente pode dar ou tirar acesso.', codigo);
      case 'RESPONSAVEL_RESERVADO':
      case 'QUEBRA_DE_VIDRO_OPERADOR_INVALIDO':
        // A API nunca deveria receber estes códigos: grava o alerta (sem pessoaId) e recusa.
        this.log.warn(`O livro de administradores recusou a linha (${codigo}).`);
        return new ErroProibido('Você não tem permissão para fazer isso.', codigo);
      case 'UPP_ROLE_GRANTS_ISOLAMENTO':
        this.log.error('O livro de administradores exige a transação em READ COMMITTED.');
        return new ErroIndisponivel('Não foi possível concluir agora. Tente novamente em instantes.', codigo);
      default:
    }
    const estado = sqlstateDe(erro);
    if (estado === SQLSTATE_TRAVA_INDISPONIVEL || estado === SQLSTATE_CANCELADA_POR_TEMPO) {
      return new ErroIndisponivel('O registro de administradores está ocupado agora. Tente novamente em instantes.', 'LIVRO_OCUPADO');
    }
    // SQLSTATE 23xxx (violação de CHECK, NOT NULL, unicidade...) é dado inválido: erro fixo, sem texto, sem DETAIL e sem pessoa_id.
    if (estado?.startsWith('23')) {
      this.log.warn(`O livro de administradores recusou a linha (SQLSTATE ${estado}).`);
      return new ErroValidacao('Não foi possível registrar: confira os dados informados.', [], 'LIVRO_DADOS_INVALIDOS');
    }
    // Código desconhecido nunca vira sucesso, e nada do texto original vai adiante.
    this.log.error('Falha inesperada ao gravar no livro de administradores.');
    return new Error('Falha ao gravar no livro de administradores.');
  }
}
