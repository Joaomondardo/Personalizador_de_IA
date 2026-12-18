import { mkdirSync } from 'node:fs';
import type { Request, RequestHandler } from 'express';
import morgan from 'morgan';
import { createStream } from 'rotating-file-stream';
import { type Ambiente, caminhoDaRaiz } from '../infrastructure/ambiente';
import './tipos-express';

/**
 * Logs de requisição com rotação diária e retenção configurável (spec 7.4).
 * Só registra metadados: rota pelo padrão (sem query nem valores de parâmetro), nunca cabeçalhos
 * completos, corpo, senha, token ou texto de mensagem. Erros (status >= 400) vão para arquivo próprio.
 */
export function criarLogsDeRequisicao(ambiente: Ambiente): RequestHandler[] {
  const dir = caminhoDaRaiz(ambiente.LOG_DIR);
  mkdirSync(dir, { recursive: true });
  const abrir = (nome: string) =>
    createStream(nome, { path: dir, interval: '1d', maxFiles: ambiente.LOG_RETENCAO_DIAS });

  const formato: morgan.FormatFn = (tokens, incoming, res) => {
    const req = incoming as Request;
    return JSON.stringify({
      data: new Date().toISOString(),
      metodo: req.method,
      // O padrão da rota (/webhooks/agent/:webhookId), nunca a URL real: ela pode conter segredo.
      rota: req.route?.path ? `${req.baseUrl ?? ''}${String(req.route.path)}` : 'desconhecida',
      status: res.statusCode,
      ms: Number(tokens['response-time'](incoming, res) ?? 0),
      bytes: Number(tokens.res(incoming, res, 'content-length') ?? 0),
      ip: req.ip,
      navegador: String(req.headers['user-agent'] ?? '').slice(0, 160),
      usuario: req.ctx?.usuarioId ?? null,
      papel: req.ctx?.papel ?? null,
      requestId: req.requestId ?? null,
    });
  };

  return [
    morgan(formato, { stream: abrir('acesso.log') }),
    morgan(formato, { stream: abrir('erro.log'), skip: (_req, res) => res.statusCode < 400 }),
  ];
}
