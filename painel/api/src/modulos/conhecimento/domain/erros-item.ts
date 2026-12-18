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
