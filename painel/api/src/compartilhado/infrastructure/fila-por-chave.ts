/**
 * Serializa tarefas com a mesma chave neste processo, em ordem de chegada. A chamada registra a tarefa de
 * forma SÍNCRONA, então quem chama primeiro executa primeiro. É a camada local da `TravaPostgres`: dentro do
 * processo mantém a ordem e evita que vários esperantes da mesma chave segurem conexões do banco.
 */
export class FilaPorChave {
  private readonly caudas = new Map<string, Promise<unknown>>();

  executar<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
    const anterior = this.caudas.get(chave) ?? Promise.resolve();
    const atual = anterior.catch(() => undefined).then(tarefa);
    this.caudas.set(chave, atual);
    const limpar = () => {
      if (this.caudas.get(chave) === atual) this.caudas.delete(chave);
    };
    atual.then(limpar, limpar);
    return atual;
  }

  get pendentes(): number {
    return this.caudas.size;
  }
}
