/**
 * Falha ao processar um item. `mensagem` já é o texto em linguagem simples que o usuário vê no item.
 * `transitorio`: vale tentar de novo (rede, limite do provedor); falso: erro definitivo.
 */
export class ErroProcessamento extends Error {
  constructor(
    mensagem: string,
    readonly transitorio: boolean = false,
  ) {
    super(mensagem);
    this.name = 'ErroProcessamento';
  }
}

export interface ConsumoLeitura {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
}

/**
 * Leitura por IA que falhou depois de o provedor receber o arquivo: foi ou pode ter sido paga, então as páginas continuam contando no
 * limite do dia. `consumo` nulo: não se sabe quanto custou (prazo estourado, conexão caída). Qualquer outro erro do leitor não custou nada.
 */
export class ErroLeituraCobrada extends ErroProcessamento {
  constructor(
    mensagem: string,
    transitorio: boolean,
    readonly consumo: ConsumoLeitura | null,
  ) {
    super(mensagem, transitorio);
    this.name = 'ErroLeituraCobrada';
  }
}
