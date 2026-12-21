import { Inject, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { EVENTO_SESSAO_INVALIDADA } from '../../../../compartilhado/domain/evento';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import { atorDaEntrada } from '../../domain/services/link-entrada';
import { LimitePorJanela } from '../../domain/services/limite-por-janela';
import { estadoDaRecusa, exigirMasterComPessoa, motivoDeRecusa, type TextosDoAcesso } from './administradores-upp.compartilhado';
import { ValidarSessaoService } from './validar-sessao.service';

/** SEC-5 (provisório): no máximo 3 revogações de OUTRO MASTER por hora, por responsável. */
export const LIMITE_REVOGACOES_POR_HORA = 3;

/**
 * Tirar o acesso à conta Upp: administrador ou equipe. Só MASTER revoga (P9). O banco recusa revogar o último MASTER e quem não tem o acesso.
 * Encerra a sessão aberta da pessoa: o cookie dela deixa de valer na requisição seguinte e a conexão em tempo real cai.
 */
export abstract class RevogarAcessoUpp {
  protected abstract readonly acesso: TextosDoAcesso;
  /** SEC-5: vale entre administradores. Tirar pessoas da equipe não derruba quem administra, e a saída delas não pode esperar. */
  protected abstract readonly limitarPorHora: boolean;
  private readonly log = new Logger(this.constructor.name);
  private readonly limite = new LimitePorJanela(LIMITE_REVOGACOES_POR_HORA, 60 * 60_000);
  /** Uma auditoria de 429 por janela e por pessoa. */
  private readonly auditoriaDoLimite = new LimitePorJanela(1, 60 * 60_000);

  constructor(
    @Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
    private readonly sessoes: ValidarSessaoService,
    private readonly eventos: EmissorEventos,
  ) {}

  async executar(ctx: ContextoAcesso, entrada: { pessoaId: string; motivo: string }, responsavelPessoaId: string | undefined): Promise<void> {
    const autorPessoaId = exigirMasterComPessoa(ctx, responsavelPessoaId);
    const chaveLimite = ctx.usuarioId as string;
    const base = { pessoaId: entrada.pessoaId, motivo: entrada.motivo, autorPessoaId };
    // Revogar a si mesmo é permitido (o banco recusa se for o último) e não conta no throttle de "outro MASTER".
    const consomeVaga = this.limitarPorHora && entrada.pessoaId !== autorPessoaId;
    if (consomeVaga) {
      const vaga = this.limite.tentar(chaveLimite);
      if (!vaga.permitido) {
        // SEC-B5: sinal de abuso. Alerta a cada recusa; auditoria no máximo uma por janela e por pessoa (não dá para inundar a trilha).
        this.log.warn(`ALERTA_ADMIN_UPP operacao=${this.acesso.alerta}_revogacao_limitada em=${new Date().toISOString()}`);
        if (this.auditoriaDoLimite.tentar(chaveLimite).permitido) await this.auditarRecusa(ctx, 'MUITAS_REVOGACOES', base);
        throw new ErroAplicacao('MUITAS_REVOGACOES', 'Muitas revogações em pouco tempo. Aguarde antes de revogar outro MASTER.', 429, { aguardarSegundos: vaga.aguardarSegundos });
      }
    }

    // SEC-6: invalida antes do commit (uma consulta em andamento não grava no cache) e de novo depois dele.
    this.sessoes.invalidarPessoa(entrada.pessoaId);
    try {
      await this.transacao.executar(ctx, async (t) => {
        await this.livro.registrar(
          ctx,
          {
            pessoaId: entrada.pessoaId,
            pessoaRotulo: null,
            acao: 'REVOGAR',
            papel: this.acesso.papel,
            responsavelId: ctx.usuarioId as string,
            responsavelPessoaId: autorPessoaId,
            responsavel: ctx.usuarioNome,
            motivo: entrada.motivo,
          },
          t,
        );
        await this.auditoria.registrar(
          ctx,
          {
            tipo: this.acesso.tipos.revogado,
            entidade: 'administrador_upp',
            entidadeId: entrada.pessoaId,
            resumo: `${this.acesso.nome} revogado de uma pessoa da Upp.`,
            mudancas: { ...base, antes: { papel: this.acesso.papel }, depois: { papel: null }, resultado: 'sucesso' },
          },
          t,
        );
      });
    } catch (erro) {
      // Erro de aplicação (409, 403, 503...) vem antes do commit: nada foi revogado, então a vaga volta (SEC-B5).
      // Qualquer outro erro pode ter vindo depois do commit: a vaga fica e a invalidação e o evento saem mesmo assim.
      const commitPossivel = !(erro instanceof ErroAplicacao);
      if (commitPossivel) this.aposRevogar(entrada.pessoaId, ctx);
      else if (consomeVaga) this.limite.devolver(chaveLimite);
      await this.auditarRecusa(ctx, motivoDeRecusa(erro), base);
      throw erro;
    }
    this.aposRevogar(entrada.pessoaId, ctx);
    this.log.warn(`ALERTA_ADMIN_UPP operacao=${this.acesso.alerta}_revogado em=${new Date().toISOString()}`);
  }

  /** Invalida o cache da pessoa e fecha a SSE dela. SEC-14: só `usuarioId`. NUNCA `dados.tenantId`: fecharia a SSE de todos os MASTERs. */
  private aposRevogar(pessoaId: string, ctx: ContextoAcesso): void {
    this.sessoes.invalidarPessoa(pessoaId);
    this.eventos.emitir({
      nome: EVENTO_SESSAO_INVALIDADA,
      tenantId: null,
      dados: { usuarioId: atorDaEntrada(ctx.exigirTenant(), pessoaId) },
    });
  }

  private async auditarRecusa(ctx: ContextoAcesso, motivoRecusa: string | undefined, base: Record<string, unknown>): Promise<void> {
    if (!motivoRecusa) return;
    try {
      const estado = await estadoDaRecusa(motivoRecusa, async () => (await this.livro.estadoDaPessoa(ctx, String(base.pessoaId))).papel);
      await this.transacao.executar(ctx, (t) =>
        this.auditoria.registrar(
          ctx,
          {
            tipo: this.acesso.tipos.recusado,
            entidade: 'administrador_upp',
            entidadeId: String(base.pessoaId),
            resumo: `Revogação recusada: ${this.acesso.nome}.`,
            mudancas: { ...base, ...estado, resultado: 'recusado', motivoRecusa },
          },
          t,
        ),
      );
    } catch {
      this.log.error('Falha ao auditar a recusa de revogação de acesso.');
    }
  }
}
