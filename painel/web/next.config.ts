import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NextConfig } from 'next';

// A porta da API vem do .env da raiz do repositório (o Next só lê o .env da própria pasta).
function portaDaApi(): string {
  if (process.env.API_PORTA) return process.env.API_PORTA;
  const arquivo = join(process.cwd(), '..', '..', '.env');
  if (existsSync(arquivo)) {
    const linha = readFileSync(arquivo, 'utf8').split(/\r?\n/).find((l) => l.startsWith('API_PORTA='));
    if (linha) return linha.slice('API_PORTA='.length).trim();
  }
  return '3101';
}

const emProducao = process.env.NODE_ENV === 'production';

/**
 * SEC-05: cabecalhos de seguranca. Notas:
 * - script-src: o App Router do Next emite scripts inline de hidratacao (self.__next_f.push) com conteudo
 *   diferente a cada pagina, que nao podem ser listados por hash. Sem nonce (exigiria middleware, que e do
 *   dono de web/src) o unico modo que nao quebra a hidratacao e 'unsafe-inline'. Um hash na lista faria o
 *   navegador IGNORAR o 'unsafe-inline', por isso o hash do script do tema NAO e usado (ele tambem quebraria a
 *   cada edicao de tema-script.ts). Pendente: CSP com nonce + 'strict-dynamic' via middleware.
 * - Em desenvolvimento o Next precisa de eval (React/HMR) e de WebSocket para o HMR.
 */
const diretivasCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${emProducao ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src 'self'${emProducao ? '' : ' ws: wss:'}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];

const cabecalhosSeguranca = [
  { key: 'Content-Security-Policy', value: diretivasCsp.join('; ') },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Sem gzip: a compressão do Next faz buffer e atrasa o SSE (GET /api/eventos).
  compress: false,
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [{ source: '/:path*', headers: cabecalhosSeguranca }];
  },
  async redirects() {
    return [
      // Telas que mudaram de lugar na visao do cliente (docs/arquitetura-visao-cliente.md, etapa C).
      { source: '/upp/habilidades', destination: '/habilidades', permanent: false },
      { source: '/upp/provedores', destination: '/provedores', permanent: false },
      { source: '/upp/usuarios', destination: '/upp/empresas', permanent: false },
      { source: '/empresa', destination: '/agentes', permanent: false },
      // Sem login proprio, convite e recuperacao de senha nao existem mais: endereco antigo cai em "Acesso indisponivel".
      { source: '/convite/:path*', destination: '/link-invalido', permanent: false },
      { source: '/recuperar/:path*', destination: '/link-invalido', permanent: false },
      { source: '/redefinir/:path*', destination: '/link-invalido', permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        // Mesma origem para o navegador. /api/internal nunca passa pelo proxy (gateway do motor).
        // Sem diferenciar maiusculas (a API tambem recusa, mas /INTERNAL nem deve chegar la).
        source: '/api/:path((?![iI][nN][tT][eE][rR][nN][aA][lL](?:/|$)).*)',
        destination: `http://127.0.0.1:${portaDaApi()}/:path`,
      },
      {
        // Webhook de agente na mesma origem do painel, como em producao (la quem encaminha e o proxy de borda).
        // Assim o endereco completo mostrado na tela (origem + caminho) vale tambem em desenvolvimento.
        source: '/webhooks/:path*',
        destination: `http://127.0.0.1:${portaDaApi()}/webhooks/:path*`,
      },
    ];
  },
};

export default config;
