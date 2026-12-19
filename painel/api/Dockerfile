# syntax=docker/dockerfile:1
# API do painel (NestJS + Prisma). Contexto de build: painel/api
# Alvos: "final" (padrão, serviço api) e "preparar" (migrações + bootstrap, comando avulso).

FROM node:22.24-bookworm-slim AS base
# openssl: motor do Prisma. socat: ponte TEMPORÁRIA (a API escuta só em 127.0.0.1; ver entrypoint.sh).
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates socat \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app/painel/api

# Ordem das camadas: sistema, dependências, cliente Prisma e, por último, o código. Um commit só de código troca só a camada do código,
# e é só ela que o servidor baixa (docs/implantacao/registro-de-imagens.md).

# ---- geracao: todas as dependências e prisma generate (sem o código)
FROM base AS geracao
ENV CHECKPOINT_DISABLE=1
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate

# ---- build: nest build
FROM geracao AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ---- deps de produção (sem scripts: o cliente Prisma gerado vem do estágio build)
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- preparar: migrações (prisma migrate deploy) e bootstrap, como dono do esquema. Não usa src nem dist: parte do geracao.
FROM geracao AS preparar
ENV CHECKPOINT_DISABLE=1
COPY scripts ./scripts
USER node
CMD ["node", "scripts/preparar-banco.mjs"]

# ---- final: só o necessário para rodar
FROM base AS final
COPY --from=deps /app/painel/api/node_modules ./node_modules
COPY --from=geracao /app/painel/api/node_modules/.prisma ./node_modules/.prisma
COPY package.json ./
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
# A API procura "docker-compose.yml" ao lado de "painel/" para achar a raiz (ambiente.ts: raizRepositorio).
# O arquivo vazio satisfaz a busca; as pastas de dados são absolutas (LOG_DIR e UPLOAD_DIR no .env).
RUN touch /app/docker-compose.yml \
 && chmod 0755 /usr/local/bin/entrypoint.sh \
 && mkdir -p /dados/logs /dados/uploads \
 && chown -R node:node /dados
COPY --from=build /app/painel/api/dist ./dist
USER node
ENV CHECKPOINT_DISABLE=1
EXPOSE 3102
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "dist/main.js"]
