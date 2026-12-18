const CODIGO_VALIDO = /^[A-Z][A-Z0-9_]*$/;

/** A interface do produto não usa travessão em mensagens ao usuário. */
function semTravessao(texto: string): string {
  return texto.replace(/\s*[—–]\s*/g, ', ');
}

/**
 * Erro de aplicação: `codigo` em MAIUSCULO_SEM_ACENTO e `mensagem` em pt-BR para o usuário.
 * O filtro HTTP devolve `{ codigo, mensagem }`.
 */
export class ErroAplicacao extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
    readonly status: number = 400,
    readonly detalhes?: unknown,
  ) {
    super(semTravessao(mensagem));
    if (!CODIGO_VALIDO.test(codigo)) {
      throw new Error(`Código de erro inválido: ${codigo} (use MAIUSCULO_SEM_ACENTO).`);
    }
    this.name = new.target.name;
  }
}

export class ErroNaoAutenticado extends ErroAplicacao {
  constructor(mensagem = 'Entre novamente para continuar.', codigo = 'NAO_AUTENTICADO') {
    super(codigo, mensagem, 401);
  }
}

export class ErroProibido extends ErroAplicacao {
  constructor(mensagem = 'Você não tem permissão para fazer isso.', codigo = 'ACESSO_NEGADO') {
    super(codigo, mensagem, 403);
  }
}

export class ErroNaoEncontrado extends ErroAplicacao {
  constructor(mensagem = 'Não encontramos o que você procura.', codigo = 'NAO_ENCONTRADO') {
    super(codigo, mensagem, 404);
  }
}

export class ErroConflito extends ErroAplicacao {
  constructor(mensagem: string, codigo = 'CONFLITO') {
    super(codigo, mensagem, 409);
  }
}

/** Sistema temporariamente sem capacidade (ex.: sem conexão de trava livre). 503: o cliente pode tentar de novo. */
export class ErroIndisponivel extends ErroAplicacao {
  constructor(mensagem = 'O sistema está ocupado agora. Tente novamente em instantes.', codigo = 'SISTEMA_OCUPADO') {
    super(codigo, mensagem, 503);
  }
}

export interface ProblemaCampo {
  campo: string;
  mensagem: string;
}

export class ErroValidacao extends ErroAplicacao {
  constructor(
    mensagem = 'Confira os campos destacados.',
    readonly campos: ProblemaCampo[] = [],
    codigo = 'DADOS_INVALIDOS',
  ) {
    super(codigo, mensagem, 400, campos);
  }
}

/** Esqueleto ainda sem implementação: os próximos lotes substituem o provider. */
export class ErroNaoImplementado extends ErroAplicacao {
  constructor(recurso: string) {
    super('NAO_IMPLEMENTADO', `Este recurso ainda não está disponível (${recurso}).`, 501);
  }
}
