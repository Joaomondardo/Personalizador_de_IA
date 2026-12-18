import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { descreverErro } from '../domain/descrever-erro';
import { ErroAplicacao, ErroValidacao } from '../domain/erros';
import './tipos-express';

/** ttl dos baldes do throttler (`compartilhado.module.ts`), usado quando o guard não informa o tempo. */
const TTL_PADRAO_SEGUNDOS = 60;

/** Toda resposta de erro é `{ codigo, mensagem }` em pt-BR (mais `campos` na validação). */
@Catch()
export class FiltroExcecoes implements ExceptionFilter {
  private readonly logger = new Logger('Erro');

  catch(erro: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request>();

    if (erro instanceof ErroAplicacao) {
      const corpo: Record<string, unknown> = { codigo: erro.codigo, mensagem: erro.message };
      if (erro instanceof ErroValidacao && erro.campos.length) corpo.campos = erro.campos;
      // Detalhes estruturados que o erro quis expor (ex.: lista de campos bloqueados, pendências de publicação).
      else if (!(erro instanceof ErroValidacao) && erro.detalhes !== undefined) corpo.detalhes = erro.detalhes;
      if (erro.status >= 500) this.logger.error(`${erro.codigo} em ${req.method} ${req.route?.path ?? '-'}`);
      const espera = (erro.detalhes as { aguardarSegundos?: unknown } | undefined)?.aguardarSegundos;
      if (erro.status === 429 && typeof espera === 'number') res.setHeader('Retry-After', String(espera));
      res.status(erro.status).json(corpo);
      return;
    }

    if (erro instanceof HttpException) {
      const status = erro.getStatus();
      if (status === 429) this.definirRetryAfter(res);
      res.status(status).json(this.traduzir(status));
      return;
    }

    // Erros de middleware (body-parser: 413, JSON malformado, charset) chegam com `status` 4xx e sem detalhe útil.
    const statusExterno = this.statusCliente(erro);
    if (statusExterno) {
      res.status(statusExterno).json(this.traduzir(statusExterno));
      return;
    }

    // Erro inesperado: só nome, código, mensagem curta e redigida e caminhos da pilha vão ao log.
    const d = descreverErro(erro);
    this.logger.error({ evento: 'erro_interno', rota: `${req.method} ${req.route?.path ?? '-'}`, erro: d.nome, codigo: d.codigo, resumo: d.mensagem, pilha: d.pilha });
    res.status(500).json({ codigo: 'ERRO_INTERNO', mensagem: 'Algo deu errado do nosso lado. Tente novamente em instantes.' });
  }

  /**
   * O guard do throttler grava `Retry-After-<balde>` (um por balde) e nunca o `Retry-After` padrão.
   * Aqui vira o maior deles (o balde que mais demora a liberar); sem nenhum, usa o ttl dos baldes (60 s).
   */
  private definirRetryAfter(res: Response): void {
    if (typeof res.getHeader !== 'function' || typeof res.setHeader !== 'function') return;
    if (res.getHeader('Retry-After') !== undefined) return;
    let segundos = 0;
    for (const nome of Object.keys(res.getHeaders?.() ?? {})) {
      if (!nome.toLowerCase().startsWith('retry-after-')) continue;
      const n = Number(res.getHeader(nome));
      if (Number.isFinite(n) && n > segundos) segundos = n;
    }
    res.setHeader('Retry-After', String(Math.ceil(segundos > 0 ? segundos : TTL_PADRAO_SEGUNDOS)));
  }

  private statusCliente(erro: unknown): number | undefined {
    if (typeof erro !== 'object' || erro === null) return undefined;
    const e = erro as { status?: unknown; statusCode?: unknown };
    const status = typeof e.status === 'number' ? e.status : typeof e.statusCode === 'number' ? e.statusCode : undefined;
    return status !== undefined && status >= 400 && status < 500 ? status : undefined;
  }

  private traduzir(status: number): { codigo: string; mensagem: string } {
    switch (status) {
      case 400:
        return { codigo: 'REQUISICAO_INVALIDA', mensagem: 'A requisição não pôde ser entendida.' };
      case 401:
        return { codigo: 'NAO_AUTENTICADO', mensagem: 'Entre novamente para continuar.' };
      case 403:
        return { codigo: 'ACESSO_NEGADO', mensagem: 'Você não tem permissão para fazer isso.' };
      case 404:
        return { codigo: 'ROTA_NAO_ENCONTRADA', mensagem: 'Não encontramos o que você procura.' };
      case 413:
        return { codigo: 'CORPO_MUITO_GRANDE', mensagem: 'O conteúdo enviado é grande demais.' };
      case 429:
        return { codigo: 'MUITAS_REQUISICOES', mensagem: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.' };
      default:
        return { codigo: 'ERRO_NA_REQUISICAO', mensagem: 'Não foi possível concluir a requisição.' };
    }
  }
}
