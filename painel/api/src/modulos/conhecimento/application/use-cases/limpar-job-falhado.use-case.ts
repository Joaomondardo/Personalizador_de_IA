import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { eventoItemStatus } from '../../domain/eventos/item-status';
import { ARMAZENAMENTO_UPLOAD, type ArmazenamentoUpload } from '../ports/armazenamento-upload.port';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';

const MENSAGEM_JOB_FALHOU = 'Não foi possível processar este item agora. Tente reprocessar em alguns minutos.';

/**
 * Job de processamento que a fila deu como FALHOU (tentativas esgotadas, lease vencido, erro fora do
 * tratamento do item): o item não pode ficar PROCESSANDO para sempre nem o upload no disco.
 * Idempotente: se o próprio processamento já marcou o item como ERRO, não faz nada além de apagar o arquivo.
 */
@Injectable()
export class LimparJobFalhadoUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    @Inject(ARMAZENAMENTO_UPLOAD) private readonly armazenamento: ArmazenamentoUpload,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
  ) {}

  async executar(tenantId: string, jobId: string): Promise<void> {
    const ctx = ContextoAcesso.doJob(tenantId, jobId);
    const dados = await this.repositorio.dadosDoJobDeProcessamento(ctx, jobId);
    if (!dados) return;
    if (dados.arquivo) await this.armazenamento.remover(dados.arquivo);
    await this.transacao.executar(ctx, async (t) => {
      if (!(await this.repositorio.transitarItem(ctx, dados.itemId, 'PROCESSANDO', 'ERRO', MENSAGEM_JOB_FALHOU, t))) return;
      this.eventos.emitir(eventoItemStatus({ tenantId, baseId: dados.baseId, itemId: dados.itemId, status: 'ERRO', erro: MENSAGEM_JOB_FALHOU }), t);
    });
  }
}
