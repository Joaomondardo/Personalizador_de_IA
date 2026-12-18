import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { eventoBaseRevisada, type MotivoRevisao } from '../domain/eventos/base-revisada';
import { aplicarDelta, type DeltaRevisao, resumirDelta } from '../domain/nova-revisao';
import { type BaseConhecimento, MODELO_DEMONSTRACAO, MODELO_OPENAI } from '../domain/tipos';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio, type RevisaoBasica } from './ports/conhecimento-repositorio.port';

const MOTIVO_POR_DELTA: Record<DeltaRevisao['tipo'], MotivoRevisao> = {
  ADICIONAR: 'ITEM_ADICIONADO',
  SUBSTITUIR: 'ITEM_EDITADO',
  REMOVER: 'ITEM_ARQUIVADO',
};

/**
 * Regra de versionamento: qualquer mudança no conjunto de itens cria uma NOVA revisão da base
 * (número sequencial, itens copiados da anterior com o delta) e aponta `revisaoAtualId` para ela.
 * Chame dentro da transação da mudança, com a linha da base já travada (`obterBase({ bloquear: true })`).
 */
@Injectable()
export class RevisaoService {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    private readonly eventos: EmissorEventos,
  ) {}

  /** Modelo de embedding de uma base nova: demonstração em desenvolvimento, OpenAI nos demais casos. */
  modeloConfigurado(): string {
    return this.ambiente.MODO_DEMONSTRACAO ? MODELO_DEMONSTRACAO : MODELO_OPENAI;
  }

  async criar(ctx: ContextoAcesso, t: TransacaoCtx, base: BaseConhecimento, delta: DeltaRevisao, tituloItem: string): Promise<RevisaoBasica> {
    const atuais = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
    const itens = aplicarDelta(atuais, delta);
    const ultima = await this.repositorio.ultimaRevisao(ctx, base.id, t);
    // A base mantém o modelo da primeira revisão: todos os trechos dela ficam comparáveis entre si.
    const modeloEmbedding = ultima?.modeloEmbedding ?? this.modeloConfigurado();
    const revisao = await this.repositorio.inserirRevisao(
      ctx,
      { baseId: base.id, numero: (ultima?.numero ?? 0) + 1, modeloEmbedding, resumo: resumirDelta(delta.tipo, tituloItem), itens },
      t,
    );
    this.eventos.emitir(
      eventoBaseRevisada({
        tenantId: base.tenantId,
        baseId: base.id,
        revisaoId: revisao.id,
        numero: revisao.numero,
        motivo: MOTIVO_POR_DELTA[delta.tipo],
        arquivada: false,
      }),
      t,
    );
    return revisao;
  }
}
