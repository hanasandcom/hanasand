export const credentials = String.raw`
def private_file(file,value,user=False):
    temp=path/('private-'+secrets.token_hex(8))
    try:
        with temp.open('x') as out:
            out.write(value)
            out.flush()
            os.fsync(out.fileno())
        if user:
            temp.chmod(0o400)
            os.chown(temp,999,999)
        temp.replace(file)
    finally:
        if temp.exists(): temp.unlink()
def check_secret(value):
    if not re.fullmatch('[a-f0-9]{64}',value): raise RuntimeError()
    return value
def connection(secret):
    check_secret(secret)
    uri=('DATABASE_URL=postgresql://postgres:'+secret+'@postgres:5432/postgres' if pg else 'REDIS_URL=redis://:'+secret+'@redis:6379/0')
    private_file(path/'connect.env',uri+'\n')
def pg_password(container,value):
    # psql computes the role verifier on the client. No plaintext SQL, argv or env.
    docker('exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-c',r'\password postgres',
           stdin=(check_secret(value)+'\n'+value+'\n').encode())
def prepare_postgres(folder):
    if not (folder/'PG_VERSION').is_file(): raise RuntimeError()
    candidate=name+'-check-'+secrets.token_hex(6)
    digest=docker('container','inspect','-f','{{.Image}}',name)
    if not re.fullmatch('sha256:[a-f0-9]{64}',digest): raise RuntimeError()
    docker('run','--rm','-d','--network','none','--name',candidate,'--log-driver','none','--memory','512m','--cpus','1',
           '-v',str(folder)+':/var/lib/postgresql/data',digest)
    try:
        for _ in range(30):
            if docker('exec',candidate,'pg_isready','-h','127.0.0.1','-U','postgres',optional=True,timeout=3): break
            time.sleep(.5)
        else: raise RuntimeError()
        pg_password(candidate,password.read_text())
        if not health(candidate): raise RuntimeError()
    finally:
        docker('stop','-t','15',candidate,timeout=22)
def detached():
    ids=docker('ps','-aq','--no-trunc').splitlines()
    if not ids or len(ids)>300: raise RuntimeError()
    lines=docker('container','inspect','-f','{{.Name}} {{json .NetworkSettings.Networks}}',*ids).splitlines()
    if len(lines)!=len(ids): raise RuntimeError()
    for line in lines:
        item,links=line.split(' ',1)
        if network in json.loads(links) and item not in ('/'+network+'-postgres','/'+network+'-redis'):
            raise RuntimeError()
def set_secret(value):
    check_secret(value)
    if pg: pg_password(name,value)
    else:
        conf=path/'redis.conf'
        content,count=re.subn(r'(?m)^requirepass [a-f0-9]{64}$','requirepass '+value,conf.read_text())
        if count!=1: raise RuntimeError()
        private_file(conf,content,True)
    private_file(password,value,True)
    # Restart to refresh bind-mounted files and close previously authenticated sessions.
    docker('restart','-t','15',name,timeout=24)
    ready()
    connection(value)
def rotate():
    detached()
    journal=path/'rotation'
    if journal.exists():
        set_secret(check_secret(journal.read_text()))
        journal.unlink()
        raise RuntimeError()
    if not health(): raise RuntimeError()
    original=check_secret(password.read_text())
    private_file(journal,original)
    try:
        set_secret(secrets.token_hex(32))
    except Exception:
        set_secret(original)
        journal.unlink()
        raise
    journal.unlink()
`
