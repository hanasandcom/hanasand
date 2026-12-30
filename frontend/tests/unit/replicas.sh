#!/usr/bin/env bash
# Isolated control-plane simulation. No daemon or systemd changes.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
export HOME=$(mktemp -d)
trap 'rm -rf "$HOME"' EXIT
bash "$root/public/templates/hanasand-replicas.sh"
cd "$HOME/.local/share/hanasand-replicas"
if bash "$root/public/templates/hanasand-replicas.sh" 2>/dev/null; then exit 1; fi
bash -n manage
if command -v docker >/dev/null; then docker compose config -q; fi
mkdir "$HOME/bin"
export PATH="$HOME/bin:$PATH"
cat > "$HOME/bin/docker" <<'MOCK'
#!/usr/bin/env bash
case "$1" in
    compose)
        case "$4" in
            ps) for ((i=1;i<=WORKERS;i++)); do printf '%012d\n' "$i"; done ;;
            up) echo "$*" >> calls ;;
            *) exit 1 ;;
        esac ;;
    inspect) echo "${HEALTH:-healthy:true}" ;;
    stats) for ((i=1;i<=WORKERS;i++)); do echo "$CPU"; done ;;
    *) exit 1 ;;
esac
MOCK
for cmd in flock systemctl; do printf '#!/bin/sh\nexit 0\n' > "$HOME/bin/$cmd"; done
chmod +x "$HOME/bin/"*
export WORKERS=0 CPU=42%
./manage start
grep -q 'app=2' calls
export WORKERS=2
./manage tick
./manage enable
./manage tick
[[ $(wc -l < calls) -eq 1 ]]
echo '0 0 0' > state
./manage tick
./manage tick
grep -q 'app=3' calls
export WORKERS=3 CPU=5%
echo '0 0 0' > state
for i in 1 2 3 4 5; do ./manage tick; done
[[ $(wc -l < calls) -eq 3 ]]
tail -1 calls | grep -q 'app=2'
echo '0 0 5' > state
WORKERS=2 ./manage tick
echo '0 2 0' > state
WORKERS=6 CPU=50% ./manage tick
if CPU=invalid ./manage tick; then exit 1; fi
if HEALTH=unhealthy:true ./manage tick; then exit 1; fi
if ./manage scale 4; then exit 1; fi
./manage disable
if ./manage scale 9; then exit 1; fi
[[ $(wc -l < calls) -eq 3 ]]
./manage scale 4
tail -1 calls | grep -q 'app=4'
echo 'Replica simulation passed'
