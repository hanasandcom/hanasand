import { credentials } from './credentials.ts'

// Guest state is private to this service and survives application redeploys.
// stdout contains status only. Never pass passwords in argv, environment or exec output.
export const databaseGuest = String.raw`
import os, sys, signal, subprocess, json, secrets, time, shutil, fcntl, re
from pathlib import Path
network, scope, engine, action, expected = sys.argv[1:]
if not re.fullmatch('hdb-[a-f0-9]{24}',network) or engine not in ('postgres','redis'): raise ValueError()
os.umask(0o077)
def deadline(*args): raise TimeoutError()
signal.signal(signal.SIGTERM,deadline)
base = Path('/var/lib')/network
path = base/engine
pg = engine=='postgres'
name = network+'-'+engine
data = path/'data'
password = path/'password'
label = 'com.hanasand.db'
image = 'postgres:16-bookworm' if pg else 'redis:7.4-bookworm'
def docker(*args, stdin=None, timeout=20, optional=False):
    r=subprocess.run(['docker',*args],input=stdin,timeout=timeout,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    if r.returncode:
        if optional: return ''
        raise RuntimeError()
    return r.stdout.decode().strip()
def health(container=name):
    if pg:
        if not docker('exec',container,'pg_isready','-h','127.0.0.1','-U','postgres',optional=True,timeout=4): return False
        out=docker('exec','-i',container,'psql','-h','127.0.0.1','-U','postgres','-W','-tAc','select 1',
            stdin=password.read_bytes()+b'\n',optional=True,timeout=4)
        return out=='1'
    out=docker('exec','-i',container,'redis-cli','--raw',stdin=b'AUTH '+password.read_bytes()+b'\nPING\n',optional=True,timeout=4)
    return out.splitlines()==['OK','PONG']
def ready():
    for _ in range(25):
        if health(): return
        time.sleep(.5)
    raise RuntimeError()
def inspect():
    ident=docker('container','inspect','-f','{{index .Config.Labels "com.hanasand.scope"}}',name,optional=True)
    if ident and ident!=scope: raise RuntimeError()
    return bool(ident)
def snapshots():
    return sorted([x.name for x in path.glob('backup-*') if re.fullmatch('backup-[0-9]{13}-[a-f0-9]{8}',x.name) and x.is_dir() and not x.is_symlink()],reverse=True)
` + credentials + String.raw`
def provision():
    if inspect() or data.exists(): raise RuntimeError()
    docker('image','inspect','-f','{{.Id}}',image,optional=True) or docker('pull',image,timeout=85)
    if not docker('network','inspect','-f','{{.Id}}',network,optional=True):
        docker('network','create','--internal','--label',label+'='+network,network)
    info=json.loads(docker('network','inspect',network))[0]
    if not info['Internal'] or info['Driver']!='bridge' or info['Labels'].get(label)!=network: raise RuntimeError()
    secret=secrets.token_hex(32)
    password.write_text(secret)
    password.chmod(0o400)
    os.chown(password,999,999)
    connection(secret)
    data.mkdir()
    args=['--name',name,'--network',network,'--network-alias',engine,'--restart','unless-stopped',
        '--label',label+'='+network,'--label','com.hanasand.scope='+scope,'--memory','512m','--cpus','1',
        '--log-driver','none','-v',str(data)+(':/var/lib/postgresql/data' if pg else ':/data')]
    if pg:
        args+=['-v',str(password)+':/run/db-password:ro','-e','POSTGRES_PASSWORD_FILE=/run/db-password',image]
    else:
        conf=path/'redis.conf'
        conf.write_text('requirepass '+secret+'\nappendonly yes\ndir /data\nmaxmemory 320mb\nmaxmemory-policy noeviction\n')
        os.chown(conf,999,999)
        conf.chmod(0o400)
        args+=['-v',str(conf)+':/run/redis.conf:ro',image,'redis-server','/run/redis.conf']
    docker('run','-d',*args)
    ready()
def copy(source,target):
    used=sum(p.lstat().st_size for p in source.rglob('*'))
    if used>8*2**30 or shutil.disk_usage(path).free < used+512*2**20: raise RuntimeError()
    def preserve(src,dst):
        result=shutil.copy2(src,dst)
        st=os.stat(src)
        os.chown(dst,st.st_uid,st.st_gid)
        return result
    shutil.copytree(source,target,symlinks=True,copy_function=preserve)
    for root,dirs,files in os.walk(target):
        st=(source/Path(root).relative_to(target)).stat()
        os.chown(root,st.st_uid,st.st_gid)
def save():
    if not health(): raise RuntimeError()
    temp=path/('partial-'+secrets.token_hex(8))
    docker('stop','-t','15',name,timeout=22)
    try:
        copy(data,temp)
        temp.rename(path/('backup-'+str(int(time.time()*1000))+'-'+secrets.token_hex(4)))
    finally:
        docker('start',name)
        if temp.exists(): shutil.rmtree(temp)
    ready()
    for old in snapshots()[3:]: shutil.rmtree(path/old)
def restore():
    if expected not in snapshots(): raise RuntimeError()
    temp=path/('restore-'+secrets.token_hex(8))
    old=path/('original-'+secrets.token_hex(8))
    try:
        copy(path/expected,temp)
        if pg: prepare_postgres(temp)
        docker('stop','-t','15',name,timeout=22)
        try:
            data.rename(old)
            temp.rename(data)
            docker('start',name)
            ready()
        except Exception:
            docker('stop','-t','10',name,optional=True)
            if old.exists():
                if data.exists(): data.rename(temp)
                old.rename(data)
            docker('start',name)
            raise
        shutil.rmtree(old)
    finally:
        if temp.exists(): shutil.rmtree(temp)
def main():
    if action=='status' and not path.exists():
        print('{"state":"absent","backups":[]}')
        return
    for directory in (base,path):
        if action=='create': directory.mkdir(exist_ok=True)
        if directory.is_symlink() or directory.stat().st_uid or directory.stat().st_mode & 0o077: raise RuntimeError()
    with open(path/'lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        marker=path/'scope'
        if action=='create' and not marker.exists(): marker.write_text(scope)
        if marker.read_text()!=scope: raise RuntimeError()
        if action=='create': provision()
        present=inspect()
        if not present and action!='status': raise RuntimeError()
        if action=='rotate': rotate()
        if (path/'rotation').exists() and action!='status': raise RuntimeError()
        if action=='backup': save()
        if action=='restore': restore()
        if action=='start':
            docker('start',name)
            ready()
        state=('ready' if health() else 'offline') if present else ('offline' if data.exists() else 'absent')
        print(json.dumps(dict(state=state,backups=snapshots()[:3],interrupted=(path/'rotation').exists())))
try: main()
except Exception: sys.exit(1)
`
