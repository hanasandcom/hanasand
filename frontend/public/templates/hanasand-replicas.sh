#!/usr/bin/env bash
# Inspect first. Run as a regular user on a Linux VM with Docker Compose v2.
# Extraction creates files only. It never starts Docker or enables the timer.
set -euo pipefail
umask 077
base="$HOME/.local/share/hanasand-replicas"
mkdir -p "$HOME/.local/share"
mkdir "$base" || { echo "Refusing to overwrite $base" >&2; exit 1; }
cd "$base"
cat > compose.yaml <<'COMPOSE'
name: hanasand-replicas
services:
  gateway:
    image: nginx:1.28-alpine
    ports:
      - "127.0.0.1:8080:80"
    volumes:
      - ./gateway.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      app:
        condition: service_healthy
    restart: unless-stopped
  app:
    image: nginx:1.28-alpine
    volumes:
      - ./app.conf:/etc/nginx/conf.d/default.conf:ro
    cpus: 0.5
    mem_limit: 256m
    restart: unless-stopped
    stop_grace_period: 20s
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/health"]
      interval: 5s
      timeout: 2s
      retries: 3
COMPOSE

cat > gateway.conf <<'GATEWAY'
resolver 127.0.0.11 valid=5s ipv6=off;
resolver_timeout 2s;
upstream replicas {
    zone replicas 64k;
    least_conn;
    server app:8080 resolve max_fails=1 fail_timeout=5s;
}
server {
    listen 80;
    location / {
        proxy_pass http://replicas;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_connect_timeout 2s;
        proxy_next_upstream error timeout http_502 http_503 http_504;
    }
}
GATEWAY

cat > app.conf <<'APP'
server {
    listen 8080;
    default_type text/plain;
    location = /health { return 200 'ok\n'; }
    location / { return 200 'Serving from $hostname\n'; }
}
APP
cat > manage <<'MANAGE'
#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$HOME/.local/share/hanasand-replicas"
exec 9>.lock
flock -n 9 || { echo 'Another operation is running.' >&2; exit 1; }
unit=hanasand-replicas
units="$HOME/.config/systemd/user"
compose() { docker compose -f compose.yaml "$@"; }
scale() {
    [[ "$1" =~ ^[2-6]$ ]] || { echo 'Choose 2–6 replicas.' >&2; return 1; }
    # Record intent before changing capacity. Do not keep retrying if Docker fails.
    printf '%s 0 0\n' "$(date +%s)" > state
    compose up -d --no-deps --no-recreate --wait --wait-timeout 90 --scale "app=$1" app
}
case "${1:-}" in
    start)
        if [[ -e enabled ]]; then echo 'Disable autoscaling first.' >&2; exit 1; fi
        existing=$(compose ps --all -q)
        if [[ -n "$existing" ]]; then echo 'Project already exists. Use scale.' >&2; exit 1; fi
        compose up -d --wait --wait-timeout 120 --scale app=2
        printf '%s 0 0\n' "$(date +%s)" > state
        ;;
    scale)
        [[ ! -e enabled ]] || { echo 'Disable autoscaling first.' >&2; exit 1; }
        scale "${2:-}"
        ;;
    enable)
        [[ -f state ]] || { echo 'Start the project first.' >&2; exit 1; }
        mkdir -p "$units"
        for ext in service timer; do
            dest="$units/$unit.$ext"
            if [[ -e "$dest" || -L "$dest" ]]; then
                cmp "$unit.$ext" "$dest"
            else
                (set -C; cat "$unit.$ext" > "$dest")
            fi
        done
        systemctl --user daemon-reload
        systemctl --user enable --now "$unit.timer"
        touch enabled
        ;;
    disable)
        rm -f enabled
        systemctl --user disable --now "$unit.timer"
        ;;
    tick)
        [[ -f enabled ]] || exit 0
        read -r last high low < state
        [[ "$last" =~ ^[0-9]+$ && "$high" =~ ^[0-9]+$ && "$low" =~ ^[0-9]+$ ]] || exit 1
        now=$(date +%s)
        (( now - last >= 300 )) || exit 0
        ids=$(compose ps --all -q app)
        [[ -n "$ids" ]] || exit 1
        read -r -a replicas <<< "$(printf '%s\n' "$ids" | tr '\n' ' ')"
        count=${#replicas[@]}
        (( count >= 2 && count <= 6 )) || exit 1
        for id in "${replicas[@]}"; do
            [[ "$id" =~ ^[a-f0-9]{12,64}$ ]] || exit 1
            [[ "$(docker inspect -f '{{.State.Health.Status}}:{{.State.Running}}' "$id")" == healthy:true ]] || exit 1
        done
        cpu=$(docker stats --no-stream --format '{{.CPUPerc}}' "${replicas[@]}")
        # Each worker has half a CPU. 35% of one core is 70% of its allowance.
        level=$(printf '%s\n' "$cpu" | LC_ALL=C awk -v count="$count" '
            !/^[0-9]+([.][0-9]+)?%$/ {bad=1}
            {sum += $1+0}
            END {
                if (bad || NR != count) exit 1
                print (sum/count >= 35 ? "high" : sum/count <= 10 ? "low" : "steady")
            }')
        if [[ "$level" == high ]]; then high=$((high+1)); else high=0; fi
        if [[ "$level" == low ]]; then low=$((low+1)); else low=0; fi
        if (( high >= 2 && count < 6 )); then scale "$((count+1))"
        elif (( low >= 5 && count > 2 )); then scale "$((count-1))"
        else printf '%s %s %s\n' "$last" "$high" "$low" > state
        fi
        ;;
    *) echo 'Use start, scale 2–6, enable or disable.' >&2; exit 1 ;;
esac
MANAGE
chmod 700 manage
cat > hanasand-replicas.service <<'SERVICE'
[Unit]
Description=Check local stateless replica demand
[Service]
Type=oneshot
TimeoutStartSec=180
ExecStart=%h/.local/share/hanasand-replicas/manage tick
SERVICE
cat > hanasand-replicas.timer <<'TIMER'
[Unit]
Description=Check replica capacity each minute
[Timer]
OnActiveSec=1min
OnUnitInactiveSec=1min
AccuracySec=5s
[Install]
WantedBy=timers.target
TIMER
echo "Created $base. Review compose.yaml and run ./manage start in that directory."
