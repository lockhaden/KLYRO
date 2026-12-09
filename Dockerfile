# syntax=docker/dockerfile:1
# Production images for Tacticians Arena. One build stage, two runtime targets:
#   docker build --target api -t tacticians-arena-api .
#   docker build --target web -t tacticians-arena-web .

FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
# The web app bakes the API address into its proxy rewrite at build time.
ARG API_URL=http://api:4000
ENV API_URL=$API_URL
RUN pnpm build
# A self-contained copy of the API with production dependencies only.
RUN pnpm --filter @tacticians-arena/api deploy --legacy --prod /out/api

FROM node:22-slim AS api
ENV NODE_ENV=production API_PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out/api ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:4000/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# `node scripts/migrate.cjs` applies database migrations with the same image.
CMD ["node", "dist/main.js"]

FROM node:22-slim AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
