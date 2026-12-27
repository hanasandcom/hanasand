// Only the trusted host-side launcher sees LXD. The guest shell starts as its console user.
// Keep command bytes on stdin, never in the SSH command line or the host shell for a VM.
function launcher(command: string, vm?: string, interactive = false) {
    if (vm !== undefined && (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(vm) || /^(root|nobody|warmv-[a-z0-9]{6})$/i.test(vm))) {
        throw new Error('Invalid guest account')
    }
    const input = Buffer.from(JSON.stringify({ command, vm })).toString('base64')
    return `import base64,json,os,re,signal,subprocess
data=json.loads(base64.b64decode("${input}"))
vm=data.get("vm")
limit=${interactive ? '[]' : '["timeout","-k","3","60"]'}
shell=${interactive ? '["python3","-c",' + JSON.stringify(supervisor) + ']' : '["sh","-s"]'}
args=limit+shell
if vm is not None:
    rows=json.loads(subprocess.check_output(["lxc","list","--format","json"],timeout=10))
    def matches(row):
        name=row["name"]
        claim=row["config"].get("user.hanasand.claimed_name")
        if re.fullmatch("warmv-[a-z0-9]{6}",name,re.I) and row["config"].get("user.hanasand.nginx_pool"):
            return row["config"].get("user.hanasand.nginx_pool")=="assigned" and claim and claim.lower()==vm.lower()
        return name.lower()==vm.lower()
    found=[row for row in rows if matches(row)]
    if len(found)!=1 or found[0]["status"]!="Running":
        print(json.dumps({"unavailable":True}))
        exit()
    name=found[0]["name"]
    login=vm.lower() if name.lower()!=vm.lower() else name
    # Fail closed if the expected guest login is missing or privileged.
    import shlex
    check='set -eu; uid=$(id -u "$1"); test "$uid" -ge 1000; test "$uid" -lt 65534; exec su -l "$1" -c ' + shlex.quote(shlex.join(shell))
    args=["lxc","exec","--mode","non-interactive",name,"--"]+limit+["sh","-c",check,"console",login]
    config=found[0]["config"]
    if config.get("image.os")=="PureDarwin" and config.get("user.hanasand.desktop")=="argon":
        # Argon has a single desktop account. Drop privileges before starting the interpreter.
        args=["lxc","exec","--mode","non-interactive","--user","501","--group","20","--cwd","/Users/user",
              "--env","HOME=/Users/user","--env","USER=user","--env","LOGNAME=user",name,"--"]+limit+[
              "/bin/sh","-c",'test "$(id -un)" = user && test "$(id -u)" = 501 && exec "$@"',"console"]+shell
`
}

// Runs beside the shell (inside the guest for a VM). EOF, SSH loss or a missing lease
// terminates the shell process group, including background children.
const supervisor = String.raw`import os,select,signal,subprocess,sys,time
def stop(*_):
    sys.exit(1)
for sig in (signal.SIGTERM,signal.SIGHUP):
    signal.signal(sig,stop)
proc=subprocess.Popen(["sh","-s"],stdin=subprocess.PIPE,start_new_session=True)
try:
    deadline=time.monotonic()+120
    while proc.poll() is None and time.monotonic()<deadline:
        if not select.select([0],[],[],1)[0]: continue
        block=os.read(0,65536)
        if not block: break
        deadline=time.monotonic()+120
        command=block.replace(b"\x00",b"")
        if command:
            proc.stdin.write(command)
            proc.stdin.flush()
finally:
    for sig in (signal.SIGTERM,signal.SIGHUP):
        signal.signal(sig,signal.SIG_IGN)
    try:
        os.killpg(proc.pid,signal.SIGTERM)
        time.sleep(0.2)
        os.killpg(proc.pid,signal.SIGKILL)
    except ProcessLookupError: pass
    proc.wait()
`

export function sessionLauncher(vm?: string) {
    const script = launcher('', vm, true) + 'os.execvp(args[0],args)'
    return `python3 -c "import base64;exec(base64.b64decode('${Buffer.from(script).toString('base64')}'))"`
}

export function machineScript(command: string, vm?: string) {
    return launcher(command, vm) + `with subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                      stderr=subprocess.STDOUT,start_new_session=True) as proc:
    import threading
    output=bytearray()
    def drain():
        while True:
            chunk=os.read(proc.stdout.fileno(),8192)
            if not chunk: break
            output.extend(chunk[:max(0,8193-len(output))])
    reader=threading.Thread(target=drain,daemon=True)
    reader.start()
    def send():
        try:
            proc.stdin.write(data["command"].encode())
            proc.stdin.close()
        except BrokenPipeError: pass
    threading.Thread(target=send,daemon=True).start()
    try: code=proc.wait(timeout=68)
    except subprocess.TimeoutExpired:
        os.killpg(proc.pid,signal.SIGKILL)
        code=124
    reader.join(timeout=1)
    print(json.dumps(dict(exitCode=code,timedOut=code==124,truncated=len(output)>8192,
                          output=output[:8192].decode("utf8","replace")),ensure_ascii=False))
`
}
