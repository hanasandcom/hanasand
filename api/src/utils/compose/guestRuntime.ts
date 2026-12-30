// Values enter through a single-use root-only file under /run. Only keys and
// runtime limits are part of the state receipt returned to the application.
export const guestRuntime = String.raw`
def read_input(command):
    if 'file' not in command: return []
    path = Path(command['file'])
    require(re.fullmatch(r'/run/hanasand-[a-f0-9-]{36}\.json',str(path)))
    with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW)) as stream:
        path.unlink()
        meta = os.fstat(stream.fileno())
        require(stat.S_ISREG(meta.st_mode) and meta.st_uid==0 and meta.st_mode & 0o077==0 and meta.st_size<=65536)
        return json.load(stream)

def store_values(state,entries):
    env = set(state.get('envNames',[]))
    files = set(state.get('secretNames',[]))
    for item in entries:
        key = item['key']
        require(re.fullmatch('APP_[A-Z][A-Z0-9_]{0,47}',key))
        require(key not in (env if item['secret'] else files))
        (files if item['secret'] else env).add(key)
    require(len(env|files)<=12)
    for item in entries:
        draft = Path('value.new')
        draft.write_text(item['value'])
        if item['secret']: draft.chmod(0o444)
        draft.replace('value-'+item['key'])
    state.update(envNames=sorted(env),secretNames=sorted(files))

def database_network():
    return 'hdb-'+hashlib.sha256((target['vm']+'/'+target['service']).encode()).hexdigest()[:24]

def linked(plan):
    return [engine for engine,key in [('postgres','linkedPostgres'),('redis','linkedRedis')] if plan.get(key)]

def verify_databases(plan):
    if not linked(plan): return
    network = database_network()
    info = json.loads(docker('network','inspect',network))[0]
    require(info['Name']==network and info['Internal'] and info['Driver']=='bridge' and info['Labels'].get('com.hanasand.db')==network)
    peers = set(info['Containers'])
    peers.difference_update(application_ids)
    for engine in ('postgres','redis'):
        name = network+'-'+engine
        if engine not in linked(plan) and not any(item['Name']==name for item in info['Containers'].values()): continue
        expected = command['databaseScopes'][engine]
        container = json.loads(docker('container','inspect',network+'-'+engine))[0]
        require(container['State']['Running'] and container['Id'] in info['Containers'])
        require(container['Config']['Labels'].get('com.hanasand.scope')==expected)
        peers.remove(container['Id'])
        directory = Path('/var/lib')/network/engine
        path = directory/'connect.env'
        for folder in [directory.parent,directory]:
            meta = folder.lstat()
            require(stat.S_ISDIR(meta.st_mode) and meta.st_uid==0 and meta.st_mode & 0o022==0)
        marker = directory/'scope'
        meta = marker.lstat()
        require(stat.S_ISREG(meta.st_mode) and meta.st_uid==0 and meta.st_size==64 and marker.read_text()==expected)
        meta = path.lstat()
        require(stat.S_ISREG(meta.st_mode) and meta.st_uid==0 and meta.st_mode & 0o077==0 and meta.st_size<512)
        pattern = (r'DATABASE_URL=postgresql://postgres:[a-f0-9]{64}@postgres:5432/postgres' if engine=='postgres'
            else r'REDIS_URL=redis://:[a-f0-9]{64}@redis:6379/0')
        require(re.fullmatch(pattern+r'\n?',path.read_text()))

    require(not peers)

def runtime(model,state):
    services = model['services']
    plan = state['plan']
    web = services['web']
    if state.get('revision'): web['labels']={'com.hanasand.revision':state['revision']}
    web.update(cpus=plan.get('cpu',0.5),mem_limit=str(plan.get('memory',512))+'m')
    env = web['environment']
    env['HANASAND_ROLE']='web'
    for key in state.get('envNames',[]):
        env[key] = Path('value-'+key).read_text().replace('$','$$')
    for key in state.get('secretNames',[]):
        model.setdefault('secrets',{})[key] = {'file':'./value-'+key}
        web.setdefault('secrets',[]).append(key)
        env[key+'_FILE'] = '/run/secrets/'+key
    if plan.get('volume'):
        model.setdefault('volumes',{})['appdata'] = {}
        web['volumes']=['appdata:/data']
        env['APP_DATA_DIR']='/data'
    if linked(plan):
        network = database_network()
        model['networks'] = {'default':{},'managed':{'external':True,'name':network}}
        web['networks']=['default','managed']
        web['env_file']=['/var/lib/'+network+'/'+engine+'/connect.env' for engine in linked(plan)]
    if state.get('workerService'):
        services['worker'] = {**web,'environment':{**env,'HANASAND_ROLE':'worker'},
            'healthcheck':{'disable':True},'deploy':{'replicas':plan.get('workers',0)}}
    return model
`
