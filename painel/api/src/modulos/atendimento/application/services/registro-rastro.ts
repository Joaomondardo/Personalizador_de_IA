import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import type { PayloadProcessar } from '../../domain/atendimento';
import { montarRastro, type SaidaParaRastro, type VersaoParaRastro } from '../../domain/rastro';
import type { DecisaoEnvio } from '../../domain/services/decisao-pos-execucao';
import { RASTROS_REPOSITORIO, type RastrosRepositorio } from '../ports/rastros-repositorio.port';

/**
 * Grava o rastro da mensagem (`execution_traces`) com todo o conteúdo CIFRADO. Nunca lança: falhar ao montar, cifrar ou gravar não pode
 * atrapalhar o atendimento. O log leva só o nome do erro (nunca texto, nome, telefone nem a mensagem do erro, que pode ecoar dados).
 */
@Injectable()
export class RegistroRastro {
  private readonly logger = new Logger('Atendimento');

  constructor(
    @Inject(RASTROS_REPOSITORIO) private readonly repositorio: RastrosRepositorio,
    private readonly cifra: CifraCredenciais,
  ) {}

  async registrar(
    ctx: ContextoAcesso,
    d: PayloadProcessar,
    versao: VersaoParaRastro,
    decisao: DecisaoEnvio,
    saida: SaidaParaRastro | null,
    requestId: string,
  ): Promise<void> {
    try {
      const { conteudo, ...meta } = montarRastro(d, versao, decisao, saida, requestId);
      await this.repositorio.inserir(ctx, { ...meta, tenantId: ctx.exigirTenant(), conteudoCifrado: this.cifra.cifrar(JSON.stringify(conteudo)) });
    } catch (erro) {
      const sqlstate = (erro as { sqlstate?: unknown } | null)?.sqlstate;
      const codigo = typeof sqlstate === 'string' ? `, SQLSTATE ${sqlstate}` : '';
      this.logger.error(`Não foi possível gravar o rastro da mensagem (${erro instanceof Error ? erro.name : 'erro'}${codigo}).`);
    }
  }
}
