import type { EmbeddingStrategy } from '../../application/ports/embedding.port';
import { embeddingDemo, MODELO_DEMO } from './embedding-demo';

/** `demo-hash-v1`: local, determinístico, sem chave. O motor usa a mesma regra na busca (contrato, seção 4). */
export class EmbeddingDemoStrategy implements EmbeddingStrategy {
  readonly modelo = MODELO_DEMO;

  async gerar(textos: string[]): Promise<number[][]> {
    return textos.map((t) => embeddingDemo(t));
  }
}
