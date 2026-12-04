# React + TypeScript admin panel (build context: repository root)
FROM node:22-bookworm-slim AS build
WORKDIR /app/apps/admin
COPY apps/admin/package.json apps/admin/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/admin/index.html apps/admin/vite.config.ts apps/admin/tsconfig.json ./
COPY apps/admin/src ./src

# These are browser-visible URLs, not secrets. They must be set at BUILD time.
ARG VITE_ADMIN_API_BASE_URL
ARG VITE_PUBLIC_SITE_URL
ENV VITE_ADMIN_API_BASE_URL=${VITE_ADMIN_API_BASE_URL} \
    VITE_PUBLIC_SITE_URL=${VITE_PUBLIC_SITE_URL}
RUN case "$VITE_ADMIN_API_BASE_URL" in https://*) ;; *) echo >&2 'ERROR: Provide HTTPS VITE_ADMIN_API_BASE_URL as a build argument'; exit 1;; esac \
 && case "$VITE_PUBLIC_SITE_URL" in https://*) ;; *) echo >&2 'ERROR: Provide HTTPS VITE_PUBLIC_SITE_URL as a build argument'; exit 1;; esac \
 && npm run build

FROM nginx:stable-alpine AS runtime
RUN apk add --no-cache curl
COPY deploy/nginx/admin.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/admin/dist/ /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl --fail --silent --show-error --max-time 4 http://127.0.0.1:80/health >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
