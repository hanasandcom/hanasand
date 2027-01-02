FROM oven/bun:1.5.0 AS deps
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/*
ARG HANASAND_STAGE_BUILD=0
COPY .git/HEAD /tmp/hanasand-source-head
RUN if [ "$HANASAND_STAGE_BUILD" = "1" ]; then test -s /tmp/hanasand-source-head; else test "$(cat /tmp/hanasand-source-head)" = "ref: refs/heads/main" || { echo "Production image builds are allowed only from the main branch." >&2; exit 1; }; fi


WORKDIR /workspace/installed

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

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV HANASAND_REPO_ROOT=/workspace

# Writable bind mounts give each check a private working copy. BuildKit
# discards changes at the end of RUN, so only publish gate results outside.
FROM source AS tests
RUN --mount=type=bind,source=frontend,target=/workspace/frontend,rw \
    ln -s /workspace/installed/node_modules ./node_modules && \
    bun run test && touch /tests-passed

FROM source AS lint
RUN --mount=type=bind,source=frontend,target=/workspace/frontend,rw \
    --mount=type=cache,id=hanasand-frontend-lint,target=/workspace/installed/node_modules/.cache,sharing=locked \
    ln -s /workspace/installed/node_modules ./node_modules && \
    bun run lint:source && touch /lint-passed

FROM source AS typed
RUN --mount=type=bind,source=frontend,target=/workspace/frontend,rw \
    --mount=type=cache,id=hanasand-frontend-types,target=/workspace/installed/node_modules/.cache,sharing=locked \
    ln -s /workspace/installed/node_modules ./node_modules && \
    bun run build:generate && bun run typecheck:build && test -s .next/types/validator.ts && cp -a .next/types /checked-types

# Keep the locked Alpine dependency tree in a layer even if BuildKit evicts
# mutable cache mounts. The runtime receives only Next's traced dependencies.
FROM oven/bun:1.5.0-alpine AS musl
WORKDIR /workspace/frontend
COPY frontend/patches ./patches
COPY frontend/package.json frontend/bun.lock* frontend/bunfig.toml ./
RUN --mount=type=cache,id=hanasand-musl-packages,target=/root/.bun/install/cache,sharing=locked \
    NODE_ENV=development bun install --frozen-lockfile

FROM musl AS assets
COPY frontend/public ./public
COPY frontend/scripts/chat-preview.js frontend/scripts/pdf-worker.mjs ./scripts/
RUN bun run build:preview && bun scripts/pdf-worker.mjs

# Compile directly on the locked dependency layer, independently of runtime assets.
FROM musl AS bundle
# A test, delivery script or API fixture change must still run the gates
# below, but cannot change the generated client or server application.
COPY --exclude=tests --exclude=test-results --exclude=docs --exclude=.vscode \
    --exclude=Dockerfile* --exclude=*.vcl --exclude=entrypoint.sh --exclude=scripts frontend/ ./
COPY frontend/scripts/chat-preview.js frontend/scripts/pdf-worker.mjs frontend/scripts/generate-static-articles.mjs \
    frontend/scripts/generate-site-search-routes.mjs frontend/scripts/generatedOutputLineCap.mjs frontend/scripts/mail-source-loader.cjs \
    frontend/scripts/prepare-mail.mjs ./scripts/
COPY --exclude=tests api/ /workspace/api/
ARG HANASAND_STAGE_BUILD=0
ENV NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production RAYON_NUM_THREADS=12 TOKIO_WORKER_THREADS=8
RUN --mount=type=tmpfs,target=/workspace/frontend/.next \
    --mount=type=cache,id=hanasand-frontend-bundle-v2,target=/workspace/frontend/.next/cache/turbopack,sharing=locked \
    export HANASAND_REPO_ROOT=/workspace HANASAND_RUNTIME_DEPLOYMENT=1 NEXT_DEPLOYMENT_ID=hs_static_release_marker_000000000000000 && \
    bun scripts/prepare-mail.mjs && export HANASAND_MAIL_PREPARED=1 && \
    bun --bun run build:generate && \
    HANASAND_EXTERNAL_TYPECHECK=1 bun run build:bundle && \
    arch=$(bun -p 'process.arch') && img=".next/standalone/frontend/node_modules/@img" && \
    if test -d "$img/sharp-linuxmusl-$arch" && test -d "$img/sharp-libvips-linuxmusl-$arch"; then \
        rm -rf "$img/sharp-linux-$arch" "$img/sharp-libvips-linux-$arch"; \
    fi && \
    mv .next/static .next/standalone/frontend/.next/static && \
    cp -a .next/types /bundle-types && cd .next/standalone && \
    find frontend/node_modules ! -type d -exec touch -h -t 200001010000 {} + -print > ../traced-files && \
    LC_ALL=C sort ../traced-files > ../ordered-files && test -s ../ordered-files && \
    tar -cf /dependencies.tar -T ../ordered-files && mv frontend/node_modules ../traced-modules && \
    tar -cf /app.tar .

# A cached bundle still depends on every verification result before packaging.
RUN --mount=type=bind,from=assets,source=/workspace/frontend/public,target=/public \
    --mount=type=bind,from=typed,source=/checked-types,target=/typed \
    --mount=type=bind,from=tests,source=/tests-passed,target=/tests-passed \
    --mount=type=bind,from=lint,source=/lint-passed,target=/lint-passed \
    diff -ru /typed /bundle-types && diff -r /public public

FROM oven/bun:1.5.0-alpine AS runner
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN apk add --no-cache varnish
COPY frontend/default.vcl /etc/varnish/default.vcl
COPY frontend/entrypoint.sh /app/entrypoint.sh
# Only the files traced by Next are packaged. Stable ordering and timestamps
# let the native Docker worker reuse this layer across application edits.
RUN --mount=type=bind,from=bundle,source=/dependencies.tar,target=/dependencies.tar \
    tar -xf /dependencies.tar && test -f frontend/node_modules/next/package.json
COPY --from=assets /workspace/frontend/public /app/frontend/public
# Keep extraction cacheable when only release metadata or verification inputs change.
RUN --mount=type=bind,from=bundle,source=/app.tar,target=/app.tar \
    tar -xf /app.tar && ln -s frontend/public /app/public
ARG HANASAND_STAGE_BUILD=0
ARG HANASAND_RELEASE_COMMIT=unknown
LABEL org.opencontainers.image.revision=$HANASAND_RELEASE_COMMIT
ENV HANASAND_STAGE_BUILD=$HANASAND_STAGE_BUILD

# Dynamic pages use Next's runtime ID. Stamp only prerendered documents,
# leaving content-addressed client chunks unchanged.
ENV NEXT_DEPLOYMENT_ID=$HANASAND_RELEASE_COMMIT
RUN --mount=type=bind,source=frontend/scripts/stamp-release.mjs,target=/stamp-release.mjs \
    if test "$NEXT_DEPLOYMENT_ID" = unknown; then export NEXT_DEPLOYMENT_ID=0000000000000000000000000000000000000000; fi && \
    find frontend/.next/routes-manifest.json frontend/.next/server -type f \
        \( -name 'routes-manifest.json' -o -name '*.html' -o -name '*.rsc' \) -exec bun /stamp-release.mjs {} +

EXPOSE 3000

# Probe frequently only during startup. Keep the steady-state cadence low.
HEALTHCHECK --start-period=30s --start-interval=250ms --interval=5s --retries=5 CMD wget -qO- http://localhost:3000/api/health
CMD ["sh", "/app/entrypoint.sh"]
