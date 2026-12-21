# Multi-stage production Dockerfile for @erp/api (NestJS + Prisma + @erp/shared)
# Build from repository root:
#   docker build -f apps/api/Dockerfile -t viora-erp-api .

FROM node:22-alpine AS builder
WORKDIR /app

# Native build deps for argon2 / Prisma engines
RUN apk add --no-cache openssl libc6-compat

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json

RUN npm ci

# Copy shared package and API source
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

# Build shared workspace, generate Prisma client, and compile NestJS API
RUN npm run build --workspace=@erp/shared \
  && npm run prisma:generate --workspace=@erp/api \
  && npm run build --workspace=@erp/api

# Prune dev dependencies? Keep Prisma CLI out of runtime unless running migrations separately
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV API_PORT=4000

RUN apk add --no-cache openssl libc6-compat \
  && mkdir -p /app/.private-storage \
  && chown -R node:node /app

COPY --from=builder --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/shared ./packages/shared
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder --chown=node:node /app/apps/api/prisma.config.ts ./apps/api/prisma.config.ts

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1

CMD ["node", "apps/api/dist/main.js"]
