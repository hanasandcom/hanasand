"""Run on Inspur every minute. Keep secrets, command lines and logs out of the catalog."""
import concurrent.futures
import json
import re
import subprocess


def query(statement):
    return subprocess.run(['docker','exec','-i','hanasand_database','sh','-c',
        'psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],
        input=statement,text=True,capture_output=True,check=True,timeout=15).stdout


def public_name(instance):
    config=instance['config']
    if re.fullmatch(r'warmv-[a-z0-9]{6}',instance['name'],re.I) and config.get('user.hanasand.nginx_pool'):
        return config.get('user.hanasand.claimed_name') if config['user.hanasand.nginx_pool']=='assigned' else None
    return instance['name']


def snapshot(instance):
    config=instance['config']
    name=public_name(instance)
    status=instance['status'].lower()
    desktop=bool(config.get('user.hanasand.desktop') or config.get('image.variant')=='desktop'
        or 'desktop' in config.get('image.description','').lower())
    services=None
    installed=None
    if status=='running' and re.fullmatch('[A-Za-z0-9][A-Za-z0-9.-]{0,62}',instance['name']):
        # A fixed read-only query, only against already running managed instances.
        try:
            result=subprocess.run(['lxc','exec','--mode','non-interactive',instance['name'],'--','sh','-c',"""
set -e
systemctl list-units --type=service --state=running --no-pager --plain --no-legend | awk '{print $1}'
systemctl list-unit-files --type=service --no-pager --no-legend | awk '{print "unit:" $1}'
if command -v docker >/dev/null; then docker ps --format '{{.Names}}'; fi
if test -x /usr/bin/Xorg || test -x /usr/bin/gnome-shell || test -x /usr/bin/startxfce4; then echo desktop_detected; fi
"""],capture_output=True,text=True,timeout=7,check=True)
            names={line.removesuffix('.service') for line in result.stdout.splitlines() if re.fullmatch('[A-Za-z0-9_.@-]{1,96}',line)}
            units={line[5:-8] for line in result.stdout.splitlines() if re.fullmatch(r'unit:[A-Za-z0-9_.@-]{1,96}\.service',line)}
            installed=sorted(units)[:256] or None
            desktop=desktop or 'desktop_detected' in names
            services=sorted(names-{'desktop_detected'})[:256] or None
        except (subprocess.SubprocessError,UnicodeError):
            pass
    return dict(name=name,power=status,desktop=desktop,services=services,installed=installed)


if __name__=='__main__':
    managed=set(query("SELECT name FROM vms WHERE deleted_at IS NULL AND primary_host='inspur'").splitlines())
    instances=json.loads(subprocess.check_output(['lxc','list','--format','json'],timeout=15))
    selected=[vm for vm in instances if public_name(vm) in managed]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        data=list(pool.map(snapshot,selected))
    encoded=json.dumps(data).encode().hex()
    query(f"""
        INSERT INTO vm_catalog(name,vm_created_at,power,desktop,services,installed,observed_at)
        SELECT v.name,v.created_at,s.power,s.desktop,s.services,s.installed,now()
        FROM jsonb_to_recordset(convert_from(decode('{encoded}','hex'),'utf8')::jsonb)
          AS s(name text,power text,desktop boolean,services jsonb,installed jsonb)
        JOIN vms v USING(name) WHERE v.deleted_at IS NULL AND v.primary_host='inspur'
        ON CONFLICT(name) DO UPDATE SET vm_created_at=excluded.vm_created_at,
          power=excluded.power,desktop=excluded.desktop,services=excluded.services,
          installed=excluded.installed,observed_at=excluded.observed_at
    """)
    print('Catalogued',len(data),'VMs')
