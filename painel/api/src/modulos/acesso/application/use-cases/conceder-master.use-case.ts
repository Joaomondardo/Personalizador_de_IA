import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente, aceitaPessoasFicticias } from '../../../../compartilhado/infrastructure/ambiente';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import { estadoDaRecusa, exigirMasterComPessoa, motivoDeRecusa, recusarPessoaReservada, recusarRotuloReservado } from './administradores-upp.compartilhado';

export interface ConcederMasterEntrada {
  pessoaId: string;
  pessoaRotulo: string;
  motivo: string;
}

export interface MasterConcedido {
  pessoaId: string;
  pessoaRotulo: string;
  papel: 'MASTER';
  concedidoEm: Date;
  concedidoPorNome: string;
}

/** Só MASTER concede MASTER (P9). O responsável vem do contexto; o banco confere que ele é MASTER vigente (C2). */
@Injectable()
export class ConcederMasterUseCase {
  private readonly log = new Logger(ConcederMasterUseCase.name);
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
  async executar(ctx: ContextoAcesso, entrada: ConcederMasterEntrada, responsavelPessoaId: string | undefined): Promise<MasterConcedido> {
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
            tipo: 'acesso.master_concedido',
            entidade: 'administrador_upp',
            entidadeId: entrada.pessoaId,
            resumo: 'MASTER concedido a uma pessoa da Upp.',
            mudancas: { ...base, antes: { papel: null }, depois: { papel: 'MASTER' }, resultado: 'sucesso' },
          },
          t,
        );
      });
    } catch (erro) {
      await this.auditarRecusa(ctx, erro, base);
      throw erro;
    }
    // Alerta operacional (§5.9): marcador fixo, tipo e horário. Sem pessoaId nem nomes.
    this.log.warn(`ALERTA_ADMIN_UPP operacao=master_concedido em=${new Date().toISOString()}`);
    return { pessoaId: entrada.pessoaId, pessoaRotulo: entrada.pessoaRotulo, papel: 'MASTER', concedidoEm: new Date(), concedidoPorNome: ctx.usuarioNome };
  }

  /** Recusa de negócio: a auditoria grava numa transação curta própria, depois do rollback. Falha ao auditar não troca o erro. */
  private async auditarRecusa(ctx: ContextoAcesso, erro: unknown, mudancas: Record<string, unknown>): Promise<void> {
    const motivoRecusa = motivoDeRecusa(erro);
    if (!motivoRecusa) return;
    try {
      await this.transacao.executar(ctx, (t) =>
        this.auditoria.registrar(
          ctx,
          {
            tipo: 'acesso.master_recusado',
            entidade: 'administrador_upp',
            entidadeId: String(mudancas.pessoaId),
            resumo: 'Concessão de MASTER recusada.',
            mudancas: { ...mudancas, ...estadoDaRecusa(motivoRecusa), resultado: 'recusado', motivoRecusa },
          },
          t,
        ),
      );
    } catch {
      this.log.error('Falha ao auditar a recusa de concessão de MASTER.');
    }
  }
}
