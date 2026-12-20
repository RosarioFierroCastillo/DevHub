# Stage 1: Build static SPA
FROM node:20.18.1-alpine3.20 AS build
WORKDIR /workspace/apps/web

COPY apps/web/package.json apps/web/package-lock.json apps/web/.npmrc ./
RUN npm ci

COPY apps/web/ ./
RUN npm run build

# Stage 2: Unprivileged static web server with SPA fallback and runtime brand volume mounts
FROM caddy:2.8.4-alpine AS runtime

RUN addgroup -g 10001 -S webgroup \
    && adduser -u 10001 -S webuser -G webgroup \
    && mkdir -p /srv /config/caddy /data/caddy \
    && chown -R webuser:webgroup /srv /config /data

COPY --from=build --chown=webuser:webgroup /workspace/apps/web/dist /srv
COPY --chown=webuser:webgroup apps/web/Caddyfile.web /etc/caddy/Caddyfile

USER 10001:10001
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/config/brand.json || exit 1

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
