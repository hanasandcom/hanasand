FROM oven/bun:1.5.0 AS deps
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/*
ARG HANASAND_STAGE_BUILD=0
COPY .git/HEAD /tmp/hanasand-source-head
RUN if [ "$HANASAND_STAGE_BUILD" = "1" ]; then test -s /tmp/hanasand-source-head; else test "$(cat /tmp/hanasand-source-head)" = "ref: refs/heads/main" || { echo "Production image builds are allowed only from the main branch." >&2; exit 1; }; fi


WORKDIR /workspace/frontend

COPY frontend/patches ./patches
COPY frontend/package.json frontend/bun.lock* frontend/bunfig.toml ./
RUN bun install

FROM deps AS source

WORKDIR /workspace/frontend
# The deploy test index intentionally checks a few cross-package contracts
# before building. Keep the Docker build context at the repository root so
# those guardrails run in production builds too.
COPY api /workspace/api
COPY docker-compose.yml /workspace/docker-compose.yml
COPY docker-compose.api.yml /workspace/docker-compose.api.yml

ARG HANASAND_RELEASE_COMMIT=unknown
ARG FRONTEND_INTERNAL_API=http://api:8080/api
ARG NEXT_PUBLIC_API=
ARG NEXT_PUBLIC_API_WS=
ARG NEXT_PUBLIC_AI_API_WS=
ARG NEXT_PUBLIC_BROWSER_API_URL=
ARG NEXT_PUBLIC_BROWSER_WS=
ARG NEXT_PUBLIC_SCANNER_API_URL=https://scanner.hanasand.com/api
ARG NEXT_PUBLIC_SCANNER_SERVICES_PAUSED=true
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV FRONTEND_INTERNAL_API=$FRONTEND_INTERNAL_API
ENV NEXT_PUBLIC_API=$NEXT_PUBLIC_API
ENV NEXT_PUBLIC_API_WS=$NEXT_PUBLIC_API_WS
ENV NEXT_PUBLIC_AI_API_WS=$NEXT_PUBLIC_AI_API_WS
ENV NEXT_PUBLIC_BROWSER_API_URL=$NEXT_PUBLIC_BROWSER_API_URL
ENV NEXT_PUBLIC_BROWSER_WS=$NEXT_PUBLIC_BROWSER_WS
ENV NEXT_PUBLIC_SCANNER_API_URL=$NEXT_PUBLIC_SCANNER_API_URL
ENV NEXT_PUBLIC_SCANNER_SERVICES_PAUSED=$NEXT_PUBLIC_SCANNER_SERVICES_PAUSED
ENV HANASAND_REPO_ROOT=/workspace
ENV NEXT_PUBLIC_HANASAND_RELEASE_COMMIT=$HANASAND_RELEASE_COMMIT

# Each branch sees the same source and its own generated files. Mount the
# large trees in memory instead of snapshotting them into intermediate layers.
FROM source AS tests
RUN --mount=type=bind,source=frontend,target=/input \
    --mount=type=tmpfs,target=/workspace/frontend/src \
    --mount=type=tmpfs,target=/workspace/frontend/tests \
    --mount=type=tmpfs,target=/workspace/frontend/public \
    cp -a /input/. ./ && bun run test && touch /tests-passed

FROM source AS lint
RUN --mount=type=bind,source=frontend,target=/input \
    --mount=type=tmpfs,target=/workspace/frontend/src \
    --mount=type=tmpfs,target=/workspace/frontend/tests \
    --mount=type=tmpfs,target=/workspace/frontend/public \
    --mount=type=cache,id=hanasand-frontend-lint,target=/workspace/frontend/node_modules/.cache,sharing=locked \
    cp -a /input/. ./ && bun run lint:source && touch /lint-passed

FROM source AS typed
RUN --mount=type=bind,source=frontend,target=/input \
    --mount=type=tmpfs,target=/workspace/frontend/src \
    --mount=type=tmpfs,target=/workspace/frontend/tests \
    --mount=type=tmpfs,target=/workspace/frontend/public \
    --mount=type=cache,id=hanasand-frontend-types,target=/workspace/frontend/node_modules/.cache,sharing=locked \
    cp -a /input/. ./ && bun run build:generate && bun run typecheck:build && test -s .next/types/validator.ts

FROM oven/bun:1.5.0-alpine AS runner
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN apk add --no-cache varnish
COPY frontend/default.vcl /etc/varnish/default.vcl
COPY frontend/entrypoint.sh /app/entrypoint.sh
# Serve a single copy of static assets from the standalone application.
ARG HANASAND_STAGE_BUILD=0
ARG HANASAND_RELEASE_COMMIT=unknown
ARG FRONTEND_INTERNAL_API=http://api:8080/api
ARG NEXT_PUBLIC_API=
ARG NEXT_PUBLIC_API_WS=
ARG NEXT_PUBLIC_AI_API_WS=
ARG NEXT_PUBLIC_BROWSER_API_URL=
ARG NEXT_PUBLIC_BROWSER_WS=
ARG NEXT_PUBLIC_SCANNER_API_URL=https://scanner.hanasand.com/api
ARG NEXT_PUBLIC_SCANNER_SERVICES_PAUSED=true
LABEL org.opencontainers.image.revision=$HANASAND_RELEASE_COMMIT
ENV HANASAND_STAGE_BUILD=$HANASAND_STAGE_BUILD

# Build in a disposable mount. Next traces both glibc and musl Sharp libraries.
# Omit the glibc pair only when both native Alpine packages are present.
RUN --mount=type=tmpfs,target=/build \
    --mount=type=cache,id=hanasand-musl-packages,target=/root/.bun/install/cache,sharing=locked \
    --mount=type=cache,id=hanasand-musl-modules,target=/build/workspace/frontend/node_modules,sharing=locked \
    --mount=type=bind,source=frontend,target=/input \
    --mount=type=bind,source=api,target=/build/workspace/api \
    --mount=type=cache,id=hanasand-frontend-musl-turbo,target=/build/workspace/frontend/.next/cache/turbopack,sharing=locked \
    cd /build/workspace/frontend && cp -a /input/. ./ && \
    NODE_ENV=development bun install --frozen-lockfile && \
    export HANASAND_REPO_ROOT=/build/workspace NEXT_PUBLIC_HANASAND_RELEASE_COMMIT=$HANASAND_RELEASE_COMMIT && \
    bun --bun run build:generate && \
    HANASAND_EXTERNAL_TYPECHECK=1 bun run build:bundle && \
    arch=$(bun -p 'process.arch') && img=".next/standalone/frontend/node_modules/@img" && \
    if test -d "$img/sharp-linuxmusl-$arch" && test -d "$img/sharp-libvips-linuxmusl-$arch"; then \
        rm -rf "$img/sharp-linux-$arch" "$img/sharp-libvips-linux-$arch"; \
    fi && \
    cp -a .next/types /bundle-types && cp -a .next/standalone/. /app/ && cp -a .next/static /app/frontend/.next/static && \
    mkdir -p /app/frontend/public && cp -a public/. /app/frontend/public/ && ln -s frontend/public /app/public

RUN --mount=type=bind,from=typed,source=/workspace/frontend/.next/types,target=/typed \
    --mount=type=bind,from=tests,source=/tests-passed,target=/tests-passed \
    --mount=type=bind,from=lint,source=/lint-passed,target=/lint-passed \
    diff -ru /typed /bundle-types && rm -r /bundle-types

EXPOSE 3000

# Probe frequently only during startup. Keep the steady-state cadence low.
HEALTHCHECK --start-period=30s --start-interval=250ms --interval=5s --retries=5 CMD wget -qO- http://localhost:3000/api/health
CMD ["sh", "/app/entrypoint.sh"]
