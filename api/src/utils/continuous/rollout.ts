// Only the worker may issue advance. Preserve a separate tag through rollback.
export const rollout = String.raw`
def advance():
    require(before['ready'] and state['image']==command['previous'])
    require(before['stack']==command['stack'])
    candidate = command['image']
    require(candidate!=state['image'] and source()[0]==candidate)
    verify_databases(state['plan'])
    old = dict(state)
    tag = state['project']+':web'
    require(json.loads(docker('image','inspect',tag))[0]['Id']==old['image'])
    require(Path('gateway.conf').read_text()==gateway(state['plan']['container']))
    require(json.loads(Path('compose.json').read_text())==topology(old))
    docker('image','tag',old['image'],state['project']+':previous')

    def install(image,operation):
        state.update(image=image,revision=secrets.token_hex(12),operation=operation,outcome='pending')
        save()
        docker('image','tag',image,tag)
        require(json.loads(docker('image','inspect',tag))[0]['Id']==image)
        Path('compose.new').write_text(json.dumps(topology(state)))
        os.replace('compose.new','compose.json')
        args = ['compose','--project-name',state['project'],'-f','compose.json','up','-d','--no-build',
                '--no-deps','--force-recreate','--scale','web='+str(state['replicas'])]
        services = ['web']
        if state.get('workerService'):
            args.extend(['--scale','worker='+str(state['plan'].get('workers',0))])
            services.append('worker')
        docker(*args,*services)
        deadline = time.monotonic()+60
        time.sleep(5)
        consecutive = 0
        while consecutive<3:
            require(time.monotonic()<deadline)
            time.sleep(3)
            if not health()['ready']:
                consecutive=0
                continue
            require(all(item['RestartCount']==0 for item in observed if item['Id'] in application_ids))
            # A cached healthy gateway result may refer to the old release.
            proxy = next(item for item in observed if item['Config']['Labels']['com.docker.compose.service']=='gateway')
            require(proxy['State'].get('Health',{}).get('Status')=='healthy')
            docker('exec',proxy['Id'],'wget','-T','3','-q','-O','/dev/null','http://127.0.0.1'+state['plan']['path'])
            consecutive+=1
        if operation=='advance': require(source()[0]==candidate)
        state['outcome']='completed'
        save()

    try:
        install(candidate,'advance')
    except Exception:
        try:
            install(old['image'],'rollback')
        except Exception:
            state['outcome']='failed'
            save()
            raise
`
