import { type LoggerService } from '@nestjs/common';
import { redigir, redigirTexto } from '../domain/redigir';
import { requestIdAtual } from './contexto-requisicao';

type Nivel = 'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal';

/**
 * Logger estruturado (uma linha JSON por evento) que passa tudo por `redigir()`.
 * Nunca registre texto de mensagem, prompt, senha, token ou chave.
 */
export class LoggerAplicacao implements LoggerService {
  log(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('log', mensagem, resto);
  }
  error(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('error', mensagem, resto);
  }
  warn(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('warn', mensagem, resto);
  }
  debug(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('debug', mensagem, resto);
  }
  verbose(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('verbose', mensagem, resto);
  }
  fatal(mensagem: unknown, ...resto: unknown[]) {
    this.escrever('fatal', mensagem, resto);
  }

  private escrever(nivel: Nivel, mensagem: unknown, resto: unknown[]) {
    const ultimo = resto[resto.length - 1];
    const contexto = typeof ultimo === 'string' ? ultimo : undefined;
    const dados = (contexto ? resto.slice(0, -1) : resto).filter((x) => x !== undefined);
    const linha = {
      t: new Date().toISOString(),
      nivel,
      contexto,
      requestId: requestIdAtual(),
      msg: typeof mensagem === 'string' ? redigirTexto(mensagem) : redigir(mensagem),
      dados: dados.length ? redigir(dados) : undefined,
    };
    const texto = JSON.stringify(linha);
    (nivel === 'error' || nivel === 'fatal' ? process.stderr : process.stdout).write(`${texto}\n`);
  }
}
