FROM grafana/k6:latest AS k6builder

FROM oven/bun:1.5.0-alpine AS deps

ARG HANASAND_STAGE_BUILD=0
COPY .git/HEAD /tmp/hanasand-source-head
RUN if [ "$HANASAND_STAGE_BUILD" = "1" ]; then test -s /tmp/hanasand-source-head; else test "$(cat /tmp/hanasand-source-head)" = "ref: refs/heads/main" || { echo "Production image builds are allowed only from the main branch." >&2; exit 1; }; fi

WORKDIR /app

COPY api/package.json api/bun.lock* api/bunfig.toml ./
RUN bun install

FROM oven/bun:1.5.0-alpine AS app-runtime-base

RUN apk add --no-cache varnish git openssh-client docker-cli curl tar postgresql-client

COPY --from=k6builder /usr/bin/k6 /usr/bin/k6

WORKDIR /app
ENV NODE_ENV=production

# The deploy checkout may have a private umask. Varnish drops privileges before reading VCL.
COPY --chown=root:varnish --chmod=0640 api/default.vcl /etc/varnish/default.vcl
RUN su -s /bin/sh varnish -c 'test -r /etc/varnish/default.vcl' && varnishd -C -f /etc/varnish/default.vcl >/dev/null 2>&1
COPY --from=deps /app/node_modules /app/node_modules
# Keep optional local GeoIP databases in a stable layer on source edits.
COPY --exclude=src --exclude=tests --exclude=scripts api/ .
COPY api/scripts ./scripts
COPY api/tests ./tests
COPY api/src ./src

COPY --chmod=0755 api/entrypoint.sh /app/entrypoint.sh
ARG HANASAND_RELEASE_COMMIT=unknown
LABEL org.opencontainers.image.revision=$HANASAND_RELEASE_COMMIT

FROM app-runtime-base AS app-review
# The full API test/lint gate is an explicit review target so production image
# builds do not block on it or inherit its build-only credentials.
RUN apk add --no-cache bash
RUN ln -s /app /api
COPY docker-compose.yml docker-compose.api.yml /
RUN --mount=from=database_schema,target=/db NODE_ENV=test DB_PASSWORD=build-test DB_HOST=localhost DB_POOL_HOST=localhost DB_POOL_PORT=18505 DB_MAX_CONN=1000 VM_API_TOKEN=build-test bun run test
RUN bun run lint

FROM app-runtime-base AS app-runtime

EXPOSE 8080

FROM app-runtime

HEALTHCHECK --start-period=60s --start-interval=250ms --interval=5s CMD wget -qO- http://localhost:8080/health
CMD ["/app/entrypoint.sh"]
