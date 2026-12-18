# syntax=docker/dockerfile:1
# Painel web (Next.js 15). Contexto de build: painel/web
# A API NÃO é configurada aqui: o rewrite /api/* do next.config.ts é fixado no BUILD com destino
# 127.0.0.1:API_PORTA (padrão 3101). Em produção o proxy (Caddy) manda /api/* direto à API, sem passar pelo rewrite.

FROM node:22.24-bookworm-slim AS build
WORKDIR /app/painel/web
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
# Limita o heap do build para caber em máquina pequena (usa swap se faltar).
ENV NODE_OPTIONS=--max-old-space-size=1536
COPY package.json package-lock.json ./
# devDependencies são necessárias no build (tailwind, typescript); NODE_ENV=production não pode pular.
RUN npm ci --include=dev
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY src ./src
RUN npm run build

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
COPY --from=build /app/painel/web/node_modules/typescript ./node_modules/typescript
COPY --from=build /app/painel/web/.next ./.next
COPY package.json next.config.ts tsconfig.json ./
RUN chown -R node:node /app/painel/web/.next
USER node
EXPOSE 3100
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3100"]
