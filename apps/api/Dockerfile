# NestJS API; MongoDB and Cloudflare R2 are external services.
# Build context must be the repository root because the seed reads src/data.
FROM node:22-bookworm-slim AS build
WORKDIR /app/apps/api
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/api/tsconfig.json ./
COPY apps/api/src ./src
COPY src/data /app/src/data
RUN npm run build && npm prune --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=3000 \
    API_BASE_PATH=api/v1 \
    MEDIA_STORAGE_PROVIDER=r2
WORKDIR /app/apps/api
COPY --from=build --chown=node:node /app/apps/api/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
# Needed by the one-time CLI seed; these are public seed inputs, not secrets.
COPY --from=build --chown=node:node /app/src/data /app/src/data
RUN mkdir -p /app/apps/api/uploads && chown node:node /app/apps/api/uploads
USER node
EXPOSE 3000
# Real endpoint returns 503 when the MongoDB connection is not ready.
HEALTHCHECK --interval=30s --timeout=8s --start-period=60s --retries=3 \
  CMD curl --fail --silent --show-error --max-time 5 "http://127.0.0.1:${PORT:-3000}/${API_BASE_PATH:-api/v1}/health" >/dev/null || exit 1
CMD ["node", "dist/main.js"]
