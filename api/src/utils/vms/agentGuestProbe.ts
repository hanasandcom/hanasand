// Fixed guest-side inspection. Never return raw logs, remote URLs, process arguments or environment.
export const guestInventory = String.raw`
export LC_ALL=C
set -f
if sockets=$(ss -H -lntup 2>/dev/null); then
    printf '%s\n' "$sockets" | awk 'NF>=5 {n=split($5,p,":"); split($7,a,"\""); print "socket",p[n],a[2]?a[2]:"listener"}'
else echo partial; fi
if units=$(systemctl list-units --type=service --state=running --no-pager --plain --no-legend 2>/dev/null); then
    printf '%s\n' "$units" | awk '$1 ~ /\.service$/ {sub(/\.service$/,"",$1); print "unit",$1}'
elif [ -d /run/systemd/system ]; then echo partial; fi
if command -v docker >/dev/null 2>&1; then
    if ! ids=$(docker ps -q 2>/dev/null); then echo partial; exit 0; fi
    for id in $ids; do
        name=$(docker inspect -f '{{.Name}}' "$id" 2>/dev/null | cut -c2-)
        if [ -z "$name" ]; then echo partial; continue; fi
        echo "docker $name"
        [ "$1" = diagnostics ] || continue
        if logs=$( (timeout 2 docker logs --since 15m --tail 200 "$id" 2>&1 && echo '__LOG_READ_OK__') | head -c 131072) && [ "$(printf '%s\n' "$logs" | tail -1)" = '__LOG_READ_OK__' ]; then
            printf '%s\n' "$logs" | awk -v name="$name" '
                /(^|[^0-9])502([^0-9]|$)/ {bad++; if (tolower($0) ~ /pwned/) related++}
                /(^|[^0-9])5[0-9][0-9]([^0-9]|$)/ {errors++}
                END {print "log",name,errors+0,bad+0,related+0}'
        fi
        dir=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$id" 2>/dev/null)
        case "$dir" in /*) ;; *) continue ;; esac
        [ -d "$dir/.git" ] || continue
        branch=$(git -C "$dir" symbolic-ref --short HEAD 2>/dev/null) || continue
        remote=$(git -C "$dir" config --get remote.origin.url 2>/dev/null) || continue
        url=$(printf '%s\n' "$remote" | sed -nE 's#^(https://|ssh://git@|git@)(github\.com|git\.hanasand\.com)[:/]([A-Za-z0-9_-]+)/([A-Za-z0-9_.-]+)$#https://\2/\3/\4#p')
        [ -n "$url" ] || continue
        current=$(git -C "$dir" rev-parse HEAD 2>/dev/null) || continue
        # Fetch objects into a temporary bare repository, never change the deployed checkout.
        tmp=$(mktemp -d /tmp/hanasand-service.XXXXXXXX) || continue
        (
            cd "$tmp" || exit
            export GIT_TERMINAL_PROMPT=0 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
            git init -q --bare || exit
            timeout 4 git -c http.followRedirects=false fetch --quiet --depth=101 --no-tags --filter=blob:none "$url" "refs/heads/$branch" || exit
            git merge-base --is-ancestor "$current" FETCH_HEAD || exit
            count=$(git rev-list --count "$current..FETCH_HEAD") || exit
            echo "git $name $count"
            git log -5 --format=%s "$current..FETCH_HEAD" | awk -v name="$name" '
              {s=tolower($0); if(s ~ /tool|agent/) print "topic",name,"tooling";
               if(s ~ /auth|session|login/) print "topic",name,"authentication";
               if(s ~ /error|fix|bug/) print "topic",name,"fixes";
               if(s ~ /deploy|release/) print "topic",name,"deployment"}'
        ) 2>/dev/null
        rm -rf -- "$tmp"
    done
fi
`
