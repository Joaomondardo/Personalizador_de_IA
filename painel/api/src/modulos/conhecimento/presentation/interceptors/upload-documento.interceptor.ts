import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import multer from 'multer';
import { from, type Observable, switchMap } from 'rxjs';
import { ErroAplicacao, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';

/**
 * Recebe o multipart (campo `arquivo`) em memória, com o limite de UPLOAD_MAX_MB. O conteúdo só vai para o
 * disco depois de conferido pelo caso de uso. Sem este limite configurado por ambiente, o do decorator seria fixo.
 */
@Injectable()
export class UploadDocumentoInterceptor implements NestInterceptor {
  private readonly receber: ReturnType<ReturnType<typeof multer>['single']>;
  private readonly limiteMb: number;

  constructor(@Inject(AMBIENTE) ambiente: Ambiente) {
    this.limiteMb = ambiente.UPLOAD_MAX_MB;
    this.receber = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: ambiente.UPLOAD_MAX_MB * 1024 * 1024, files: 1, fields: 5, parts: 7 },
    }).single('arquivo');
  }

  intercept(contexto: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = contexto.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const lido = new Promise<void>((resolve, reject) => {
      this.receber(req, res, (erro: unknown) => (erro ? reject(this.traduzir(erro)) : resolve()));
    });
    return from(lido).pipe(switchMap(() => next.handle()));
  }

  private traduzir(erro: unknown): Error {
    if (erro instanceof multer.MulterError) {
      if (erro.code === 'LIMIT_FILE_SIZE') return new ErroAplicacao('ARQUIVO_MUITO_GRANDE', `O arquivo passa do limite de ${this.limiteMb} MB.`, 413);
      if (erro.code === 'LIMIT_UNEXPECTED_FILE') return new ErroValidacao('Envie o arquivo no campo "arquivo".', [{ campo: 'arquivo', mensagem: 'Campo de arquivo inesperado.' }]);
      return new ErroValidacao('Não foi possível ler o arquivo enviado.', [{ campo: 'arquivo', mensagem: 'Envio inválido.' }]);
    }
    return new ErroValidacao('Não foi possível ler o arquivo enviado.', [{ campo: 'arquivo', mensagem: 'Envio inválido.' }]);
  }
}
