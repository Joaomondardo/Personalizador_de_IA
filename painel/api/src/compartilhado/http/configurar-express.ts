import type { NestExpressApplication } from '@nestjs/platform-express';
import type { IncomingMessage } from 'node:http';
import { caminhoDaRequisicao, temPrefixo } from './caminho';

/**
 * Ajustes do Express que a segurança consome (usado pelo main.ts e pelos testes de integração):
 * - `case sensitive routing` e `strict routing`: `/INTERNAL/x` e `//internal/x` não casam rota nenhuma.
 *   (As guardas também normalizam o caminho em `caminho.ts`: defesa em duas camadas.)
 * - `trust proxy` por número de saltos (PROXIES_CONFIAVEIS). O proxy de borda DEVE sobrescrever
 *   o X-Forwarded-For; com 0 saltos o IP é sempre o do socket.
 */
export function configurarExpress(app: NestExpressApplication, proxiesConfiaveis: number): void {
  app.disable('x-powered-by');
  app.set('case sensitive routing', true);
  app.set('strict routing', true);
  // O Express 5 cria o router sob demanda e o Nest pode tocá-lo antes deste ponto: ajusta o router
  // já criado também, pois as opções são lidas na criação de cada rota (e nada foi registrado ainda).
  const roteador = (app.getHttpAdapter().getInstance() as { router?: { caseSensitive?: boolean; strict?: boolean } }).router;
  if (roteador) {
    roteador.caseSensitive = true;
    roteador.strict = true;
  }
  app.set('trust proxy', proxiesConfiaveis > 0 ? proxiesConfiaveis : false);
}

/** Limite do corpo JSON de qualquer rota (acima disso o filtro de exceções responde 413 sem detalhe). */
export const LIMITE_CORPO_JSON = '1mb';

/**
 * Corpo JSON com limite e, SÓ nas rotas `/webhooks/*`, guarda o corpo bruto em `req.rawBody` (assinatura HMAC do
 * canal se confere sobre os bytes exatos, não sobre o JSON reanalisado). As demais rotas (entrada, sessão) não
 * guardam cópia do corpo. Usado pelo main.ts e pelos testes de integração. Equivale a `rawBody: true` restrito.
 */
export function configurarCorpo(app: NestExpressApplication): void {
  app.useBodyParser('json', {
    limit: LIMITE_CORPO_JSON,
    verify: (req: IncomingMessage, _res: unknown, buf: Buffer) => {
      const r = req as IncomingMessage & { originalUrl?: string; rawBody?: Buffer };
      if (temPrefixo(caminhoDaRequisicao({ originalUrl: r.originalUrl ?? '', url: r.url ?? '' }), '/webhooks')) r.rawBody = Buffer.from(buf);
    },
  });
}
