import { Buffer } from 'node:buffer'

type FileEntry = { path: string, content: string }

function validateFiles(files: FileEntry[]) {
    if (!Array.isArray(files) || files.length > 500) throw new Error('Invalid project files.')
    const paths = new Set<string>()
    let size = 0
    for (const entry of files) {
        if (entry?.path === '.dockerignore' && typeof entry.content === 'string') continue
        if (!entry || typeof entry.path !== 'string' || typeof entry.content !== 'string'
            || entry.path.length > 255
            || entry.path.includes('\\') || [...entry.path].some(c => c.charCodeAt(0) < 32)
            || entry.path.split('/').some(part => !part || /^\.{1,2}$|^\.(env.*|git|npmrc|next|dockerignore)$|^node_modules$/i.test(part))
            || paths.has(entry.path)) throw new Error('Invalid project file path.')
        paths.add(entry.path)
        size += Buffer.byteLength(entry.content)
        if (size > 1048576) throw new Error('Project exceeds 1 MiB.')
    }
    if (!paths.has('package.json')) throw new Error('A package.json is required.')
}

// Build instructions and Compose settings always come from the server, never from repository files.
// No bind mounts or engine socket are exposed to project processes.
export const projectDockerfile = `FROM node:22-bookworm-slim
WORKDIR /app
RUN chown node:node /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node package*.json ./
RUN if [ -f package-lock.json ]; then cmd=ci; else cmd=install; fi; npm "$cmd" --ignore-scripts --no-audit --no-fund
COPY --chown=node:node . .
RUN --network=none npm run build
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0","-p","3000"]
`

export const projectCompose = `services:
  web:
    build: .
    restart: unless-stopped
    ports:
      - "127.0.0.1:\${PORT:-3000}:3000"
    cap_drop: [ALL]
    security_opt: [no-new-privileges]
    pids_limit: 256
    mem_limit: 1536m
    cpus: 2
`

const guest = String.raw`
import json, os, pathlib, subprocess, sys, tempfile, threading, time, uuid

data=json.load(sys.stdin)
image=data["imageKey"]
project=image.split(":")[0]
port=data["port"]
log=bytearray()
truncated=False
deadline=time.monotonic()+415

def docker(*args,limit=60,quiet=False):
    global truncated
    remaining=min(limit, deadline-time.monotonic())
    if remaining<=0: raise subprocess.TimeoutExpired("docker",0)
    with subprocess.Popen(["docker",*args],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT) as proc:
        tail=bytearray()
        def drain():
            global truncated
            while True:
                chunk=os.read(proc.stdout.fileno(),8192)
                if not chunk: return
                tail.extend(chunk)
                del tail[:-8192]
                if not quiet:
                    log.extend(chunk)
                    if len(log)>8192: truncated=True
                    del log[:-8192]
        reader=threading.Thread(target=drain,daemon=True)
        reader.start()
        try: code=proc.wait(timeout=remaining)
        except subprocess.TimeoutExpired:
            proc.kill()
            raise
        reader.join(1)
        if code:
            if quiet: log.extend(tail)
            raise subprocess.CalledProcessError(code,"docker")
        return tail.decode("utf8","replace").strip()

def build(root):
    source=root/"source"
    source.mkdir()
    for file in data["files"]:
        if file["path"]==".dockerignore": continue
        path=source/file["path"]
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(file["content"],encoding="utf8")
    config=root/"Build"
    config.write_text(${JSON.stringify(projectDockerfile)})
    temp="ha-test-"+uuid.uuid4().hex
    try:
        docker("build","--progress=plain","-f",str(config),"-t",temp,str(source),limit=300)
        if data["command"].strip():
            try:
                docker("run","--name",temp,"--rm","--network=none","--cap-drop=ALL","--security-opt=no-new-privileges",
                       "--pids-limit=256","--memory=1536m","--cpus=2",temp,"timeout","-k","3","85","sh","-c",data["command"],limit=95)
            finally:
                cleanup("rm","-f",temp)
        docker("tag",temp,image)
        log.extend(b" Build and tests passed.")
    finally:
        cleanup("image","rm",temp)

def cleanup(*args):
    try: subprocess.run(["docker",*args],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=8)
    except subprocess.TimeoutExpired: pass

def deploy(root):
    import socket
    expected=docker("image","inspect","--format","{{.Id}}",image,quiet=True)
    compose=root/"compose.json"
    args=["compose","-p",project,"-f",str(compose)]
    # Reuse the existing network on redeploy. On busy Docker engines the
    # standard pools can be exhausted even though small private subnets remain.
    def free_subnet():
        import ipaddress
        routes=json.loads(subprocess.check_output(["ip","-j","-4","route","show","table","all"],timeout=4))
        used=[ipaddress.ip_network(r["dst"],strict=False) for r in routes if r.get("dst") not in (None,"default")]
        for network in ipaddress.ip_network("10.254.0.0/16").subnets(new_prefix=28):
            if not any(network.overlaps(existing) for existing in used): return str(network)
        raise ValueError("No available private Docker subnet.")
    subnet=None
    network=project+"_default"
    if docker("network","ls","--filter","name=^"+network+"$","--format","{{.Name}}",quiet=True)==network:
        current=docker("network","inspect",network,"--format","{{(index .IPAM.Config 0).Subnet}}",quiet=True)
        if current.startswith("10.254.") and current.endswith("/28"): subnet=current
    def configure(ref):
        config={"services":{"web":{"image":ref,"pull_policy":"never","restart":"unless-stopped",
            "ports":["127.0.0.1:"+str(port)+":3000"],"cap_drop":["ALL"],"security_opt":["no-new-privileges"],"pids_limit":256,
            "mem_limit":"1536m","cpus":2}}}
        if subnet: config["networks"]={"default":{"ipam":{"config":[{"subnet":subnet}]}}}
        compose.write_text(json.dumps(config))
    configure(image)
    old=docker(*args,"ps","-q","web",quiet=True)
    previous=docker("inspect","--format","{{.Image}}",old,quiet=True) if old else None
    if old and not docker(*args,"port","web","3000",quiet=True).endswith(":"+str(port)):
        raise ValueError("Existing deployment uses another port.")
    if not old:
        with socket.socket() as sock:
            try: sock.bind(("127.0.0.1",port))
            except OSError: raise ValueError("Port is already in use.")
    try:
        def up(): docker(*args,"up","-d","--no-build","--pull","never","web")
        try: up()
        except subprocess.CalledProcessError:
            if old or b"all predefined address pools have been fully subnetted" not in log: raise
            subnet=free_subnet()
            configure(image)
            log.clear()
            up()
        instance=docker(*args,"ps","-q","web",quiet=True)
        if not instance or docker("inspect","--format","{{.Image}}",instance,quiet=True)!=expected:
            raise ValueError("Deployment image verification failed.")
        import http.client
        for _ in range(25):
            client=http.client.HTTPConnection("127.0.0.1",port,timeout=2)
            try:
                client.request("GET","/")
                status=client.getresponse().status
                if 200<=status<400:
                    log.extend((" HTTP "+str(status)).encode())
                    return
            except (OSError,http.client.HTTPException): pass
            finally: client.close()
            time.sleep(1)
        raise ValueError("Website health check failed.")
    except Exception:
        if previous:
            configure(previous)
            docker(*args,"up","-d","--no-build","--pull","never","web")
        else: docker(*args,"down")
        raise

code=0
try:
    with tempfile.TemporaryDirectory(prefix="ha-project-") as folder:
        os.chdir(folder)
        (deploy if data["deploy"] else build)(pathlib.Path(folder))
except subprocess.CalledProcessError as error: code=error.returncode
except subprocess.TimeoutExpired: code=124
except ValueError as error:
    log.extend(str(error).encode())
    code=1
except OSError:
    log.extend(b" Guest Docker or filesystem unavailable.")
    code=1
print(json.dumps(dict(ok=code==0,output=log[-8192:].decode("utf8","replace"),exitCode=code,
                      truncated=truncated or len(log)>8192,timedOut=code==124),ensure_ascii=False))
`

export function projectScript(vm: string, files: FileEntry[], command: string, imageKey: string, deploy: boolean, port: number) {
    if (typeof vm !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(vm) || /^warmv-[a-z0-9]{6}$/i.test(vm)
        || typeof imageKey !== 'string' || !/^ha-[0-9a-f]{16}:[0-9a-f]{64}$/.test(imageKey)
        || typeof deploy !== 'boolean' || !Number.isInteger(port) || port < 1024 || port > 65535
        || typeof command !== 'string' || command.includes('\0') || Buffer.byteLength(command) > 8192) {
        throw new Error('Invalid project request.')
    }
    if (!deploy) validateFiles(files)
    const data = { files: deploy ? [] : files, command: deploy ? '' : command, imageKey, deploy, port }
    const payload = Buffer.from(JSON.stringify(data)).toString('base64')
    return `import base64,json,re,subprocess
vm=${JSON.stringify(vm.toLowerCase())}
def matches(row):
    name=row["name"]
    claim=row["config"].get("user.hanasand.claimed_name")
    if re.fullmatch("warmv-[a-z0-9]{6}",name):
        return row["config"].get("user.hanasand.nginx_pool")=="assigned" and claim and claim.lower()==vm
    return not claim and name.lower()==vm
rows=json.loads(subprocess.check_output(["lxc","list","--format","json"],timeout=10))
found=[row for row in rows if matches(row)]
if len(found)!=1 or found[0]["status"]!="Running":
    print(json.dumps(dict(ok=False,exitCode=1,output="A unique running VM is required.",truncated=False,timedOut=False)))
else:
    args=["lxc","exec","--mode","non-interactive",found[0]["name"],"--","timeout","-k","5","445","python3","-c",${JSON.stringify(guest)}]
    result=subprocess.run(args,input=base64.b64decode("${payload}"),timeout=455)
    exit(result.returncode)
`
}
