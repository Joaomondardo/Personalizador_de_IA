# syntax=docker/dockerfile:1
# Painel web (Next.js 15). Contexto de build: painel/web
# A API NÃO é configurada aqui: o rewrite /api/* do next.config.ts é fixado no BUILD com destino
# 127.0.0.1:API_PORTA (padrão 3101). Em produção o proxy (Caddy) manda /api/* direto à API, sem passar pelo rewrite.

# Ordem das camadas: dependências e, por último, o .next. Um commit só de código troca só a camada do .next, e é só ela que o servidor
# baixa (docs/implantacao/registro-de-imagens.md).

FROM node:22.24-bookworm-slim AS ferramentas
WORKDIR /app/painel/web
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# devDependencies são necessárias no build (tailwind, typescript); NODE_ENV=production não pode pular.
RUN npm ci --include=dev

FROM ferramentas AS build
ENV NEXT_TELEMETRY_DISABLED=1
# Limita o heap do build para caber em máquina pequena (usa swap se faltar).
ENV NODE_OPTIONS=--max-old-space-size=1536
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY src ./src
# .next/cache só acelera um build seguinte na mesma pasta: não serve em produção e não vai para a imagem.
RUN npm run build && rm -rf .next/cache

FROM node:22.24-bookworm-slim AS deps
WORKDIR /app/painel/web
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22.24-bookworm-slim AS final
WORKDIR /app/painel/web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 HOSTNAME=0.0.0.0
COPY --from=deps /app/painel/web/node_modules ./node_modules
# typescript (devDependency) é necessário em runtime: o Next o usa para ler next.config.ts.
COPY --from=ferramentas /app/painel/web/node_modules/typescript ./node_modules/typescript
COPY package.json next.config.ts tsconfig.json ./
# O dono já vai no COPY: um "RUN chown -R" depois gravaria o .next inteiro de novo, em outra camada.
COPY --from=build --chown=node:node /app/painel/web/.next ./.next
USER node
EXPOSE 3100
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3100"]
