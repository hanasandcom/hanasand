#!/bin/sh

# THIS IS THE API ENTRYPOINT. SEE /ui/entrypoint.sh FOR THE FRONTEND ENTRYPOINT.

mkdir -p /root/.ssh
chmod 700 /root/.ssh
# HTTP-only deployment bridges do not run the repository sync worker.
if [ "${API_HTTP_ONLY:-0}" != 1 ]; then
    ssh-keyscan github.com >> /root/.ssh/known_hosts 2>/dev/null &
fi

if [ -n "${API_SSH_KEY:-}" ]; then
    echo "$API_SSH_KEY" | tr -d '\r' | sed 's/\\n/\n/g' > /root/.ssh/id_ed25519
    chmod 600 /root/.ssh/id_ed25519
fi

CRON_GID="${MANAGED_CRON_GID:-990}"
if [ -n "$CRON_GID" ]; then
    addgroup -g "$CRON_GID" host-cron 2>/dev/null || true
    addgroup bun host-cron 2>/dev/null || true
fi

# Starts cron
crond -f &

# Starts varnish
varnishd -a :8080 -f /etc/varnish/default.vcl -s malloc,512m &

# Starts API. Chromium sandboxes are headed; Xvfb gives them a real display in Docker.
export DISPLAY="${DISPLAY:-:99}"
Xvfb "$DISPLAY" -screen 0 1920x1080x24 >/tmp/xvfb.log 2>&1 &
export BROWSER_SANDBOX_PROVIDER_DISPLAY="${BROWSER_SANDBOX_PROVIDER_DISPLAY:-:100}"
if [ "$BROWSER_SANDBOX_PROVIDER_DISPLAY" != "$DISPLAY" ]; then
    Xvfb "$BROWSER_SANDBOX_PROVIDER_DISPLAY" -screen 0 1920x1080x24 >/tmp/xvfb-provider.log 2>&1 &
fi
printf '%s\n' '{"level":"info","event":"api_process_starting"}'
if [ "${API_HTTP_ONLY:-0}" != 1 ] && [ -d /releases ] && [ "${RECOVERY_ESSENTIAL_ONLY:-0}" != 1 ]; then
    exec bun --no-env-file scripts/serve-release.ts
fi
exec bun --no-env-file src/index.ts
