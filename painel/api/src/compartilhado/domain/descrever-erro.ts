import { redigirTexto } from './redigir';

const LIMITE_MENSAGEM = 200;

export interface ErroDescrito {
  nome: string;
  codigo?: string;
  mensagem: string;
  /** Só linhas "at ..." (funções e caminhos de arquivo), sem a mensagem do erro. */
  pilha: string[];
}

/**
 * Resumo de um erro inesperado seguro para log: nunca a mensagem bruta (erros do Prisma e do
 * driver carregam valores de e-mail e parâmetros de SQL). Erros do Prisma perdem a mensagem e
 * ficam só com o código; os demais ficam com a primeira linha, redigida, sem literais entre aspas
 * nem e-mails, truncada.
 */
export function descreverErro(erro: unknown): ErroDescrito {
  if (!(erro instanceof Error)) return { nome: typeof erro, mensagem: '[valor lançado não era um Error]', pilha: [] };
  const bruto = (erro as { code?: unknown }).code;
  const codigo = typeof bruto === 'string' ? bruto : undefined;
  const ehPrisma = /^PrismaClient|^DriverAdapter|^PostgresError|^DatabaseError/.test(erro.name);
  const primeiraLinha = (erro.message.split('\n').find((l) => l.trim()) ?? '').trim();
  const limpa = redigirTexto(primeiraLinha)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/'[^']*'/g, "'[valor]'")
    .replace(/"[^"]{1,}"/g, '"[valor]"');
  const mensagem = ehPrisma ? '[mensagem do banco omitida]' : limpa.slice(0, LIMITE_MENSAGEM);
  const pilha = (erro.stack ?? '')
    .split('\n')
    .filter((l) => /^\s+at /.test(l))
    .slice(0, 8)
    .map((l) => redigirTexto(l.trim()));
  return { nome: erro.name, codigo, mensagem, pilha };
}
