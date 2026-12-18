import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { CifraCredenciais } from '../../../../compartilhado/infrastructure/cifra';
import type { PayloadProcessar } from '../../domain/atendimento';
import { type CodigoFalhaReprocessavel, type PayloadFalha, VALIDADE_FALHA_MS } from '../../domain/falha-mensagem';
import { FALHAS_REPOSITORIO, type FalhasRepositorio } from '../ports/falhas-repositorio.port';

/**
 * Guarda o texto CIFRADO das mensagens que falharam por 24 horas, para a conta Upp reprocessar (exceção consciente à regra de
 * não guardar conteúdo de mensagem). Nada aqui lança: falhar ao guardar nunca atrapalha o atendimento nem a mensagem de problemas.
 * O log nunca leva texto, contato nem o conteúdo do erro (só o nome dele).
 */
@Injectable()
export class RegistroFalhas {
  private readonly logger = new Logger('Atendimento');

  constructor(
    @Inject(FALHAS_REPOSITORIO) private readonly repositorio: FalhasRepositorio,
    private readonly cifra: CifraCredenciais,
  ) {}

  async guardar(ctx: ContextoAcesso, d: PayloadProcessar, versaoId: string, codigo: CodigoFalhaReprocessavel): Promise<void> {
    try {
      const conteudo: PayloadFalha = { mensagem: d.mensagem, contato: d.contato, recebidoEm: d.recebidoEm };
      await this.repositorio.registrar(ctx, {
        tenantId: ctx.exigirTenant(),
        agenteId: d.agenteId,
        canalTipo: d.canalTipo,
        conversaId: d.conversaId,
        mensagemId: d.mensagem.id,
        versaoId,
        codigo,
        payloadCifrado: this.cifra.cifrar(JSON.stringify(conteudo)),
        expiraEm: new Date(Date.now() + VALIDADE_FALHA_MS),
        reprocesso: d.tentativaReprocesso !== undefined,
      });
    } catch (erro) {
      this.logger.error(`Não foi possível guardar a falha da mensagem para reprocesso (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }

  /** O reprocesso terminou sem voltar a falhar: a falha deixa de esperar. */
  async concluirReprocesso(ctx: ContextoAcesso, d: PayloadProcessar): Promise<void> {
    try {
      await this.repositorio.concluirReprocesso(ctx, d.agenteId, d.canalTipo, d.mensagem.id);
    } catch (erro) {
      this.logger.error(`Não foi possível marcar o reprocesso como concluído (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }
}
