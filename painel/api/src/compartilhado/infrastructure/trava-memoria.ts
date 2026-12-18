import { type ResultadoTrava, TravaExclusiva } from '../domain/trava-exclusiva';
import { FilaPorChave } from './fila-por-chave';

/** Só por processo. Para testes de unidade; produção usa `TravaPostgres`. */
export class TravaMemoria extends TravaExclusiva {
  private readonly fila = new FilaPorChave();
  private readonly emUso = new Set<string>();

  executar<T>(chave: string, fn: () => Promise<T>): Promise<T> {
    return this.fila.executar(chave, fn);
  }

  async tentar<T>(chave: string, fn: () => Promise<T>): Promise<ResultadoTrava<T>> {
    if (this.emUso.has(chave)) return { obtida: false };
    this.emUso.add(chave);
    try {
      return { obtida: true, valor: await fn() };
    } finally {
      this.emUso.delete(chave);
    }
  }
}
