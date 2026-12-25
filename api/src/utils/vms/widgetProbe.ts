// Classify inside the guest. Neither raw messages nor container identifiers leave it.
// Only a bounded number of recent messages from each source are sampled.
export const widgetGuest = String.raw`
export LC_ALL=C
set -f
scan() {
    source=$1
    shift
    ( "$@" 2>&1 && printf '\n__END_OF_SAMPLE__\n' ) | head -c 131072 | awk -v source="$source" '
    {
        line=tolower($0)
        if (line ~ /out of memory|oom.kill|oomkilled|no space left on device/) kind=1
        else if (line ~ /panic:|segmentation fault|fatal[: ]|failed to start |uncaught exception/) kind=2
        else if (line ~ /(http\/[0-9.]+[" ]+|status(code)?[" :=]+|http +)502([^0-9]|$)/) kind=3
        else if (line ~ /(http\/[0-9.]+[" ]+|status(code)?[" :=]+|http +)5[0-9][0-9]([^0-9]|$)/) kind=4
        else if (line ~ /connection refused|connection timed out|upstream timed out/) kind=5
        else if (line ~ /(^|[^a-z])error([^a-z]|$)/) kind=6
        else if (line ~ /systemd\[1\]: started /) kind=7
        else if (line ~ /systemd\[1\]: stopped /) kind=8
        else if (line ~ /(http\/[0-9.]+[" ]+|status(code)?[" :=]+|http +)2[0-9][0-9]([^0-9]|$)/) kind=9
        else next
        counts[kind]++
        time=substr($1,1,19)
        if (time ~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]$/)
            if (kind<=6) events[(seen++)%3]="event " source " " time " " kind
            else info[(normal++)%3]="event " source " " time " " kind
    }
    END {
        if ($0!="__END_OF_SAMPLE__") { print "partial"; exit }
        print "sample",counts[1]+0,counts[2]+0,counts[3]+0,counts[4]+0,counts[5]+0,counts[6]+0
        for (n=1;n<=3 && n<=seen;n++) print events[(seen-n)%3]
        for (n=1;n<=3 && n<=normal;n++) print info[(normal-n)%3]
    }'
}
if command -v journalctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    scan System journalctl --since '15 min ago' --no-pager --utc -p info -o short-iso -n 200
fi
if command -v docker >/dev/null 2>&1; then
    if ! ids=$(docker ps -aq --limit 13 2>/dev/null); then echo partial; exit 0; fi
    count=0
    for id in $ids; do
        count=$((count+1))
        if [ "$count" -gt 12 ]; then echo partial; break; fi
        case "$id" in *[!a-f0-9]*) echo partial; continue ;; esac
        scan Docker docker logs --timestamps --since 15m --tail 200 "$id"
    done
fi
`

export const vmNamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/

// One inventory round trip per host. Resolve the public name, including claimed
// pool guests, before issuing a fixed, read-only command against an exact match.
export function widgetProbe(names: string[]) {
    if (names.length > 512 || names.some(name => !vmNamePattern.test(name))) throw new Error('Invalid VM selection.')
    return String.raw`
import concurrent.futures, json, random, re, subprocess, time
names = ${JSON.stringify(names)}
guest = ${JSON.stringify(widgetGuest)}.encode()
instances = json.loads(subprocess.check_output(['lxc','list','--format','json'], timeout=4, stderr=subprocess.DEVNULL))
index = {}
for vm in instances:
    cfg = vm.get('config', {})
    if cfg.get('user.hanasand.nginx_pool') and cfg.get('user.hanasand.nginx_pool') != 'assigned': continue
    public = cfg.get('user.hanasand.claimed_name') or vm['name']
    index.setdefault(public.lower(), []).append(vm)
deadline = time.monotonic()+7
def inspect(name):
    matches = index.get(name.lower(), [])
    if len(matches)!=1: return None
    vm = matches[0]
    if vm.get('status') == 'Stopped': return 'stopped'
    instance = vm['name']
    if vm.get('status') != 'Running' or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9._-]{0,62}',instance): return None
    remaining = min(4, deadline-time.monotonic())
    if remaining < 0.3: return None
    try:
        args = ['timeout','-k','1',str(remaining),'lxc','exec','--mode','non-interactive',instance,'--','sh','-s']
        with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as job:
            job.stdin.write(guest)
            job.stdin.close()
            output = job.stdout.read(4097)
            job.stdout.close()
            if job.wait(timeout=2) or len(output)>4096: return None
            lines = output.decode('ascii').splitlines()
            samples = [line for line in lines if re.fullmatch(r'partial|sample( [0-9]{1,3}){6}',line)]
            events = [line for line in lines if re.fullmatch(r'event (Docker|System) \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d [1-9]',line)]
            if len(samples)>14 or len(lines)!=len(events)+len(samples): return None
            return samples + sorted(events, key=lambda line: (int(line[-1])<=6, line.split()[2]), reverse=True)[:3]
    except Exception:
        return None
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    # A guest that times out repeatedly must not starve later names.
    order = list(range(len(names)))
    random.shuffle(order)
    results = [None] * len(names)
    for i, report in zip(order, pool.map(inspect, [names[i] for i in order])):
        results[i] = report
    print(json.dumps(results))
`
}
