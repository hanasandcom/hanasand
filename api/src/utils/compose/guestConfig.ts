import { guestRuntime } from './guestRuntime.ts'

// All artifacts are generated in the guest. Credentials never cross the VM boundary.
export const guestConfig = guestRuntime + String.raw`
def topology(state):
    plan = state['plan']
    common = {'restart':'unless-stopped','mem_limit':'512m','cpus':0.5,'pids_limit':256,
              'logging':{'driver':'local','options':{'max-size':'10m','max-file':'2'}}}
    def check(*argv):
        return {'test':['CMD',*argv],'interval':'5s','timeout':'3s','retries':10,'start_period':'15s'}
    env = {'PORT':str(plan['container'])}
    deps = {}
    web = {**common,'image':state['project']+':web','pull_policy':'never','environment':env,
           'security_opt':['no-new-privileges:true'],'cap_drop':['ALL']}
    bind = '0.0.0.0' if plan.get('publicHttp') else '127.0.0.1'
    services = {'web':web,'gateway':{**common,'image':'nginx:1.28-alpine','ports':['%s:%d:80'%(bind,plan['port'])],
        'volumes':['./gateway.conf:/etc/nginx/conf.d/default.conf:ro'],'depends_on':['web'],
        'healthcheck':check('wget','-q','-O','/dev/null','http://127.0.0.1'+plan['path'])}}
    model = {'services':services}
    if plan['postgres']:
        model['secrets'] = {'db_password':{'file':'./db-password'}}
        model.setdefault('volumes',{})['pgdata'] = {}
        web['secrets'] = ['db_password']
        env.update(PGHOST='database',PGDATABASE='app',PGUSER='app',POSTGRES_PASSWORD_FILE='/run/secrets/db_password')
        services['database'] = {**common,'image':'postgres:16-alpine','secrets':['db_password'],
            'volumes':['pgdata:/var/lib/postgresql/data'],
            'environment':{'POSTGRES_PASSWORD_FILE':'/run/secrets/db_password','POSTGRES_DB':'app','POSTGRES_USER':'app'},
            'healthcheck':check('pg_isready','-U','app','-d','app')}
        deps['database'] = {'condition':'service_healthy'}
    if plan['redis']:
        model.setdefault('volumes',{})['redisdata'] = {}
        env['REDIS_URL'] = 'redis://cache:6379/0'
        services['cache'] = {**common,'image':'redis:7-alpine',
            'command':['redis-server','--appendonly','yes','--maxmemory','192mb','--maxmemory-policy','noeviction'],
            'volumes':['redisdata:/data'],'healthcheck':check('redis-cli','ping')}
        deps['cache'] = {'condition':'service_healthy'}
    if deps: web['depends_on'] = deps
    return runtime(model,state)

def gateway(port):
    return """resolver 127.0.0.11 valid=5s ipv6=off;
upstream replicas {
    zone replicas 64k;
    least_conn;
    server web:%d resolve max_fails=1 fail_timeout=5s;
}
server {
    listen 80;
    location / {
        proxy_pass http://replicas;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_connect_timeout 2s;
    }
}
""" % port
`
