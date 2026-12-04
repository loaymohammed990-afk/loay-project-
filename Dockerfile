# Public React + TypeScript portfolio (build context: repository root)
FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY src ./src
COPY public ./public
# The public site shares a request/error helper with the admin source.
COPY apps/admin/src/errors.ts ./apps/admin/src/errors.ts

# Vite variables are baked into static files at build time, not at container runtime.
ARG VITE_PUBLIC_API_BASE_URL
ARG VITE_MEDIA_ORIGIN
ENV VITE_PUBLIC_API_BASE_URL=${VITE_PUBLIC_API_BASE_URL} \
    VITE_MEDIA_ORIGIN=${VITE_MEDIA_ORIGIN}
RUN case "$VITE_PUBLIC_API_BASE_URL" in https://*) ;; *) echo >&2 'ERROR: Provide HTTPS VITE_PUBLIC_API_BASE_URL as a build argument'; exit 1;; esac \
 && case "$VITE_MEDIA_ORIGIN" in https://*) ;; *) echo >&2 'ERROR: Provide HTTPS VITE_MEDIA_ORIGIN as a build argument'; exit 1;; esac \
 && npm run build

FROM nginx:stable-alpine AS runtime
RUN apk add --no-cache curl
COPY deploy/nginx/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl --fail --silent --show-error --max-time 4 http://127.0.0.1:80/health >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
