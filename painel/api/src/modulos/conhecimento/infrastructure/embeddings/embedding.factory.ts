import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { EmbeddingFactory, EmbeddingStrategy } from '../../application/ports/embedding.port';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { ErroProcessamento } from '../../domain/erros-item';
import { MENSAGEM_SEM_CHAVE, MODELO_DEMONSTRACAO, MODELO_OPENAI } from '../../domain/tipos';
import { EmbeddingDemoStrategy } from './embedding-demo.strategy';
import { EmbeddingOpenAiStrategy } from './embedding-openai.strategy';
import type { OrigemChave } from '../chave-recusada';

/**
 * Escolhe a estratégia pelo modelo registrado na revisão (arquitetura, seção 9), sem if/else por modelo.
 * A chave do provedor só é buscada quando o modelo exige: a demonstração nunca toca em `ProvedoresApi`.
 */
@Injectable()
export class EmbeddingFactoryImpl implements EmbeddingFactory {
  private readonly estrategias: Record<string, (ctx: ContextoAcesso) => Promise<EmbeddingStrategy>> = {
    [MODELO_DEMONSTRACAO]: async () => new EmbeddingDemoStrategy(),
    [MODELO_OPENAI]: async (ctx) => {
      let chave: string | null = null;
      let origem: OrigemChave = { provedorId: null, chaveDaEmpresa: false };
      try {
        const resolvida = await this.provedores.chaveParaEmbedding(ctx);
        if (resolvida.modelo === MODELO_OPENAI) {
          chave = resolvida.chave;
          origem = { provedorId: resolvida.provedorId ?? null, chaveDaEmpresa: resolvida.chaveDaEmpresa ?? false };
        }
      } catch (erro) {
        // Erro de regra do provedor (sem chave, chave ilegível) é definitivo. Qualquer outro (banco, rede) é
        // transitório: propaga para a fila tentar de novo em vez de condenar o item.
        if (!(erro instanceof ErroAplicacao)) throw erro;
        chave = null;
      }
      if (!chave) throw new ErroProcessamento(MENSAGEM_SEM_CHAVE);
      return new EmbeddingOpenAiStrategy(chave, undefined, origem);
    },
  };

  constructor(@Inject(ProvedoresApi) private readonly provedores: ProvedoresApi) {}

  obter(ctx: ContextoAcesso, modelo: string): Promise<EmbeddingStrategy> {
    const criar = this.estrategias[modelo];
    if (!criar) throw new ErroProcessamento('Este item usa um modelo de busca que não está disponível.');
    return criar(ctx);
  }
}
