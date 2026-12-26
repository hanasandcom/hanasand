FROM oven/bun:1.5.0 AS deps
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git && rm -rf /var/lib/apt/lists/*
ARG HANASAND_STAGE_BUILD=0
COPY .git/HEAD /tmp/hanasand-source-head
RUN if [ "$HANASAND_STAGE_BUILD" = "1" ]; then test -s /tmp/hanasand-source-head; else test "$(cat /tmp/hanasand-source-head)" = "ref: refs/heads/main" || { echo "Production image builds are allowed only from the main branch." >&2; exit 1; }; fi


WORKDIR /workspace/frontend

COPY frontend/package.json frontend/bun.lock* frontend/bunfig.toml ./
RUN bun install

FROM deps AS source

WORKDIR /workspace/frontend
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

# The deploy test index intentionally checks a few cross-package contracts
# before building. Keep the Docker build context at the repository root so
# those guardrails run in production builds too.
COPY frontend ./
COPY api /workspace/api
COPY docker-compose.yml /workspace/docker-compose.yml
COPY docker-compose.api.yml /workspace/docker-compose.api.yml
RUN bun scripts/code-inventory.mjs /workspace /workspace/frontend/code-inventory.json
# BuildKit runs these branches concurrently. Each gets an isolated source tree.
FROM source AS tests
RUN bun run test && touch /tests-passed

# lint includes the same standalone tsc used by the local build command.
# Its success gates the image, so bundling can run in parallel without repeating tsc.
FROM source AS lint
RUN --mount=type=cache,id=hanasand-frontend-lint,target=/workspace/frontend/node_modules/.cache,sharing=locked \
    bun run lint && touch /lint-passed

FROM source AS compiled
RUN bun run build:bundle

# Make verification mandatory even when targeting the builder stage directly.
FROM compiled AS builder
COPY --from=tests /tests-passed /tests-passed
COPY --from=lint /lint-passed /lint-passed

FROM oven/bun:1.5.0-alpine AS runner

ARG HANASAND_STAGE_BUILD=0
ARG HANASAND_RELEASE_COMMIT=unknown
LABEL org.opencontainers.image.revision=$HANASAND_RELEASE_COMMIT

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV HANASAND_STAGE_BUILD=$HANASAND_STAGE_BUILD

RUN apk add --no-cache varnish

COPY frontend/default.vcl /etc/varnish/default.vcl
COPY frontend/entrypoint.sh /app/entrypoint.sh
COPY --from=builder /workspace/frontend/.next/standalone ./
COPY --from=builder /workspace/frontend/.next/static /app/frontend/.next/static
COPY --from=builder /workspace/frontend/public /app/public
# Private source inventory is served only through the authenticated owner endpoint.
COPY --from=builder /workspace/frontend/code-inventory.json /app/code-inventory.json

EXPOSE 3000

CMD chmod +x /app/entrypoint.sh; /app/entrypoint.sh
