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
COPY frontend ./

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

# BuildKit runs these branches concurrently. Each gets an isolated source tree.
FROM source AS tests
RUN bun run test && touch /tests-passed

FROM source AS lint
RUN --mount=type=cache,id=hanasand-frontend-lint,target=/workspace/frontend/node_modules/.cache,sharing=locked \
    bun run lint:source && touch /lint-passed

# Both branches must see exactly the same generated application sources.
FROM source AS prepared
# The test and lint branches already enforce line caps and line length.
RUN node scripts/generate-static-articles.mjs && node scripts/generate-site-search-routes.mjs

FROM prepared AS typed
RUN --mount=type=cache,id=hanasand-frontend-types,target=/workspace/frontend/node_modules/.cache,sharing=locked \
    bun run typecheck:build && test -s .next/types/validator.ts

FROM prepared AS compiled
# Keep Next's transient files off the overlay filesystem. Export the many
# small standalone files together and cache traced packages separately.
RUN --mount=type=tmpfs,target=/workspace/frontend/.next \
    --mount=type=cache,id=hanasand-frontend-turbo,target=/workspace/frontend/.next/cache/turbopack,sharing=locked \
    HANASAND_EXTERNAL_TYPECHECK=1 bun run build:bundle && \
    cp -a .next/types /bundle-types && \
    tar --sort=name --mtime=@0 -cf /dependencies.tar -C .next/standalone/frontend node_modules && \
    mv .next/standalone/frontend/node_modules .next/traced-packages && \
    mv .next/static .next/standalone/frontend/.next/static && \
    tar -cf .next/bundle.tar -C .next/standalone . && \
    gzip -1c .next/bundle.tar > /bundle.tar.gz

FROM oven/bun:1.5.0-alpine AS runner

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN apk add --no-cache varnish

# Checksum a deterministic tar stream instead of walking the traced dependency
# tree on overlayfs. Only a dependency change invalidates this runtime layer.
RUN --mount=type=bind,from=compiled,source=/dependencies.tar,target=/dependencies.tar \
    mkdir -p frontend && tar -xf /dependencies.tar -C frontend
# The image cannot be exported until all four parallel branches pass.
RUN --mount=type=bind,from=compiled,source=/bundle-types,target=/bundle-types \
    --mount=type=bind,from=typed,source=/workspace/frontend/.next/types,target=/checked-types \
    --mount=type=bind,from=tests,source=/tests-passed,target=/tests-passed \
    --mount=type=bind,from=lint,source=/lint-passed,target=/lint-passed \
    diff -ru /checked-types /bundle-types

# Release metadata must not invalidate the dependency extraction layer.
ARG HANASAND_STAGE_BUILD=0
ARG HANASAND_RELEASE_COMMIT=unknown
LABEL org.opencontainers.image.revision=$HANASAND_RELEASE_COMMIT
ENV HANASAND_STAGE_BUILD=$HANASAND_STAGE_BUILD

COPY frontend/default.vcl /etc/varnish/default.vcl
COPY frontend/entrypoint.sh /app/entrypoint.sh
COPY --from=source /workspace/frontend/public /app/public
COPY --from=compiled /bundle.tar.gz /bundle.tar.gz

EXPOSE 3000

# Probe frequently only during startup. Keep the steady-state cadence low.
HEALTHCHECK --start-period=30s --start-interval=500ms --interval=5s --retries=5 CMD wget -qO- http://localhost:3000/api/health
CMD ["sh", "/app/entrypoint.sh"]
