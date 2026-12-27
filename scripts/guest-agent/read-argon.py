"""Read bounded, one-way launchd reports. Never mount a running guest filesystem."""
import json
import os
from pathlib import Path
import re
import subprocess
import time

def read_guest(vm):
    name = vm['name']
    uid = vm['config']['volatile.uuid']
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9.-]{0,62}', name) or not re.fullmatch('[a-f0-9-]{36}', uid):
        return
    disk = Path('/data/lxd/virtual-machines') / name / 'root.img'
    # Only hand the unprivileged parser a read-only file descriptor.
    with disk.open('rb') as volume:
        with subprocess.Popen(['timeout', '4', 'setpriv', '--reuid=lxd', '--regid=lxd',
                               '--clear-groups', '--no-new-privs', 'debugfs', '-R',
                               'cat /private/var/db/hanasand-inventory',
                               f'/proc/self/fd/{volume.fileno()}?offset=68157440'],
                              pass_fds=(volume.fileno(),), stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as reader:
            report = reader.stdout.read(131073)
            if len(report) > 131072:
                reader.stdout.close()
                return
    lines = report.decode('ascii', 'replace').splitlines()
    if not lines or not lines[0].isdigit() or lines[-1] != 'complete' or abs(time.time()-int(lines[0])) > 120:
        return
    result = {'timestamp': int(lines[0])}
    for field in ('run', 'unit', 'exe'):
        result[field] = sorted({line.split(':',1)[1] for line in lines[1:-1]
                                if re.fullmatch(field + r':[a-zA-Z0-9_+.@-]{1,96}', line)})
    if not result['run'] or 'sh' not in result['exe']:
        return
    destination = Path('/run/hanasand-argon') / uid
    temporary = destination.with_suffix('.tmp')
    temporary.write_text(json.dumps(result))
    temporary.replace(destination)

for guest in json.loads(subprocess.check_output(['lxc','list','status=running','user.hanasand.desktop=argon','--format=json'], timeout=10)):
    try:
        if guest['config'].get('image.os') == 'PureDarwin':
            read_guest(guest)
    except (OSError, ValueError, KeyError, subprocess.SubprocessError):
        print('Failed to read Argon inventory for', guest['name'])
