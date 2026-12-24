// Only the trusted host-side launcher sees LXD. The guest shell starts as its console user.
// Keep command bytes on stdin, never in the SSH command line or the host shell for a VM.
function launcher(command: string, vm?: string, lifetime = 60) {
    if (vm !== undefined && (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(vm) || /^(root|nobody|warmv-[a-z0-9]{6})$/i.test(vm))) {
        throw new Error('Invalid guest account')
    }
    const input = Buffer.from(JSON.stringify({ command, vm })).toString('base64')
    return `import base64,json,os,re,signal,subprocess
data=json.loads(base64.b64decode("${input}"))
vm=data.get("vm")
args=["timeout","-k","3","${lifetime}","sh","-s"]
if vm is not None:
    rows=json.loads(subprocess.check_output(["lxc","list","--format","json"],timeout=10))
    def matches(row):
        name=row["name"]
        claim=row["config"].get("user.hanasand.claimed_name")
        if re.fullmatch("warmv-[a-z0-9]{6}",name):
            return row["config"].get("user.hanasand.nginx_pool")=="assigned" and claim and claim.lower()==vm.lower()
        return not claim and name.lower()==vm.lower()
    found=[row for row in rows if matches(row)]
    if len(found)!=1 or found[0]["status"]!="Running":
        print(json.dumps({"unavailable":True}))
        exit()
    name=found[0]["name"]
    login=vm.lower() if name.lower()!=vm.lower() else name
    # Fail closed if the expected guest login is missing or privileged.
    check='set -eu; uid=$(id -u "$1"); test "$uid" -ge 1000; test "$uid" -lt 65534; exec su -l "$1" -c "sh -s"'
    args=["lxc","exec","--mode","non-interactive",name,"--","timeout","-k","3","${lifetime}","sh","-c",check,"console",login]
`
}

export function sessionLauncher(vm?: string) {
    const script = launcher('', vm, 720) + 'os.execvp(args[0],args)'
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
