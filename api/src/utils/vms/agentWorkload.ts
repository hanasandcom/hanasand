import { randomUUID } from 'node:crypto'

// The shell runs only in a disposable workload. Never mount the target filesystem,
// Docker socket, credentials or network namespace into a model-controlled process.
export function workloadScript(vm: string | undefined, command: string, preview: boolean) {
    if (vm !== undefined && !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(vm)) throw new Error('Invalid target')
    if (!command.trim() || command.includes('\0') || Buffer.byteLength(command) > 8192) throw new Error('Invalid command')
    const input = Buffer.from(JSON.stringify({ vm, command, preview, id: randomUUID() })).toString('base64')
    return `import base64,json,re,subprocess,time
data=json.loads(base64.b64decode("${input}"))
prefix=[]
def call(args,timeout=10):
    return subprocess.check_output(prefix+args,timeout=timeout,stderr=subprocess.DEVNULL,text=True).strip()
if data.get("vm"):
    rows=json.loads(call(["lxc","list","--format","json"]))
    matches=[v for v in rows if (v["config"].get("user.hanasand.claimed_name") or v["name"]).lower()==data["vm"].lower()]
    if len(matches)!=1 or matches[0]["status"]!="Running": raise ValueError("Unavailable VM")
    name=matches[0]["name"]
    if not re.fullmatch("[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}",name): raise ValueError("Invalid instance")
    prefix=["lxc","exec","--mode","non-interactive",name,"--"]
    for attempt in range(15):
        try:
            call(["docker","version","--format","{{.Server.Version}}"],3)
            break
        except subprocess.SubprocessError:
            if attempt==14: raise
            time.sleep(1)
label="ai-"+data["id"]
args=["docker","run","--rm","--name",label,"--read-only","--cap-drop=ALL","--security-opt=no-new-privileges",
      "--pids-limit=64","--memory=192m","--cpus=0.5","--user=101:101","--tmpfs=/tmp:rw,nosuid,nodev,size=48m",
      "--workdir=/tmp","--log-driver=none"]
if data["preview"]:
    if not data.get("vm"): raise ValueError("VM required")
    image="nginxinc/nginx-unprivileged:stable-alpine"
    call(args+["-d","-p","8080",image,"sh","-c","exec timeout 900 nginx -g 'daemon off;'"],60)
    port=int(call(["docker","inspect","--format",'{{(index (index .NetworkSettings.Ports "8080/tcp") 0).HostPort}}',label]))
    for attempt in range(10):
        try:
            call(["docker","exec",label,"wget","-q","-O","/dev/null","http://127.0.0.1:8080/"],3)
            break
        except subprocess.SubprocessError:
            if attempt==9: raise
            time.sleep(0.4)
    print(json.dumps(dict(ok=True,port=port,expiresInSeconds=900)))
else:
    args+=["--network=none","alpine:3.22","timeout","30","sh","-c",data["command"]]
    with subprocess.Popen(prefix+args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL) as p:
        output=p.stdout.read(8193)
        if len(output)>8192: p.kill()
        code=p.wait(timeout=50)
        print(json.dumps(dict(ok=code==0,exitCode=code,output=output[:8192].decode("utf8","replace"),truncated=len(output)>8192)))
`
}
