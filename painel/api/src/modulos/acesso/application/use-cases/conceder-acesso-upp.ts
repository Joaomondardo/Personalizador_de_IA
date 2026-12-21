import { Inject, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente, aceitaPessoasFicticias } from '../../../../compartilhado/infrastructure/ambiente';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import type { PapelConcedido } from '../../domain/services/papel-da-sessao';
import { estadoDaRecusa, exigirMasterComPessoa, motivoDeRecusa, recusarPessoaReservada, recusarRotuloReservado, type TextosDoAcesso } from './administradores-upp.compartilhado';

export interface ConcederAcessoEntrada {
  pessoaId: string;
  pessoaRotulo: string;
  motivo: string;
}

export interface AcessoConcedido {
  pessoaId: string;
  pessoaRotulo: string;
  papel: PapelConcedido;
  concedidoEm: Date;
  concedidoPorNome: string;
}

/**
 * Dar acesso à conta Upp: administrador ou equipe, com as mesmas travas. Só MASTER concede (P9). O responsável vem do contexto; o banco
 * confere que ele é MASTER vigente (C2). O papel é da classe, nunca do pedido.
 */
export abstract class ConcederAcessoUpp {
  protected abstract readonly acesso: TextosDoAcesso;
  private readonly log = new Logger(this.constructor.name);
  private readonly aceitaFicticios: boolean;

  constructor(
    @Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
    @Inject(AMBIENTE) ambiente: Ambiente,
  ) {
    this.aceitaFicticios = aceitaPessoasFicticias(ambiente);
  }

  /** `responsavelPessoaId`: a `pessoa.id` da sessão assinada validada (nunca do corpo). */
  async executar(ctx: ContextoAcesso, entrada: ConcederAcessoEntrada, responsavelPessoaId: string | undefined): Promise<AcessoConcedido> {
    const autorPessoaId = exigirMasterComPessoa(ctx, responsavelPessoaId);
    recusarPessoaReservada(entrada.pessoaId, this.aceitaFicticios);
    recusarRotuloReservado(entrada.pessoaRotulo);

    const base = { pessoaId: entrada.pessoaId, pessoaRotulo: entrada.pessoaRotulo, motivo: entrada.motivo, autorPessoaId };
    try {
      // Transação curta, sem I/O externo: o livro e a auditoria de estado juntos. O evento só sairia depois do commit (a concessão não emite).
      await this.transacao.executar(ctx, async (t) => {
        await this.livro.registrar(
          ctx,
          {
            pessoaId: entrada.pessoaId,
            pessoaRotulo: entrada.pessoaRotulo,
            acao: 'CONCEDER',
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
            tipo: this.acesso.tipos.concedido,
            entidade: 'administrador_upp',
            entidadeId: entrada.pessoaId,
            resumo: `${this.acesso.nome} concedido a uma pessoa da Upp.`,
            mudancas: { ...base, antes: { papel: null }, depois: { papel: this.acesso.papel }, resultado: 'sucesso' },
          },
          t,
        );
      });
    } catch (erro) {
      await this.auditarRecusa(ctx, erro, base);
      throw erro;
    }
    // Alerta operacional (§5.9): marcador fixo, tipo e horário. Sem pessoaId nem nomes.
    this.log.warn(`ALERTA_ADMIN_UPP operacao=${this.acesso.alerta}_concedido em=${new Date().toISOString()}`);
    return { pessoaId: entrada.pessoaId, pessoaRotulo: entrada.pessoaRotulo, papel: this.acesso.papel, concedidoEm: new Date(), concedidoPorNome: ctx.usuarioNome };
  }

  /** Recusa de negócio: a auditoria grava numa transação curta própria, depois do rollback. Falha ao auditar não troca o erro. */
  private async auditarRecusa(ctx: ContextoAcesso, erro: unknown, mudancas: Record<string, unknown>): Promise<void> {
    const motivoRecusa = motivoDeRecusa(erro);
    if (!motivoRecusa) return;
    try {
      const estado = await estadoDaRecusa(motivoRecusa, async () => (await this.livro.estadoDaPessoa(ctx, String(mudancas.pessoaId))).papel);
      await this.transacao.executar(ctx, (t) =>
        this.auditoria.registrar(
          ctx,
          {
            tipo: this.acesso.tipos.recusado,
            entidade: 'administrador_upp',
            entidadeId: String(mudancas.pessoaId),
            resumo: `Concessão recusada: ${this.acesso.nome}.`,
            mudancas: { ...mudancas, ...estado, resultado: 'recusado', motivoRecusa },
          },
          t,
        ),
      );
    } catch {
      this.log.error('Falha ao auditar a recusa de concessão de acesso.');
    }
  }
}
