"""Count established SPICE sockets across all API workers on this LXD host."""
import json
import os
import re
import subprocess
import time
from pathlib import Path

ROOT = '/var/lib/hanasand-pd' if os.getenv('PD_VENUS') == '1' else '/var/snap/lxd/common/lxd'
SOCKET = re.compile(re.escape(ROOT) + r'/logs/([a-zA-Z0-9][a-zA-Z0-9.-]{0,62})/qemu\.spice')
SCRIPT = Path(__file__).with_name('chrome-session.py')
GRACE = 3


def viewers(rows):
    active = set()
    for row in rows:
        fields = row.split()
        if len(fields) == 8 and fields[5] == '03':
            match = SOCKET.fullmatch(fields[7])
            if match:
                active.add(match[1])
    return active


def connected():
    active = viewers(Path('/proc/net/unix').read_text().splitlines())
    # Accepted Unix streams are listed in the connecting client's network
    # namespace. Resolve the API PID again after container replacements.
    names = os.getenv('PD_CONSOLE_CLIENTS', 'hanasand_api').split()
    for name in names:
        result = subprocess.run(['docker', 'inspect', '--type', 'container',
                                 '--format', '{{.State.Pid}}', name],
                                capture_output=True, text=True, timeout=3)
        if result.returncode:
            if 'No such' in result.stderr:
                continue
            raise RuntimeError('Cannot resolve console namespace')
        pid = int(result.stdout)
        if pid > 0:
            table = Path(f'/proc/{pid}/net/unix')
            active.update(viewers(table.read_text().splitlines()))
    return active


def lxd(path, body=None):
    args = ['curl', '-q', '-sS', '--max-time', '20', '--unix-socket',
            ROOT + '/unix.socket', 'http://localhost' + path]
    if body is not None:
        args.extend(['--json', json.dumps(body)])
    response = json.loads(subprocess.check_output(args, timeout=22))
    if response.get('type') == 'error':
        if response.get('error_code') == 404 and body is None and path.count('/') == 3:
            return None  # Instance deleted before disconnect.
        raise RuntimeError('LXD request failed')
    return response


def reconcile(name, action):
    path = '/1.0/instances/' + name
    instance = lxd(path)
    if instance is None:
        return
    config = instance['metadata']['config']
    if config.get('user.hanasand.desktop') != 'argon' or config.get('user.hanasand.chrome-session') != 'enabled':
        return
    if action == 'close' and instance['metadata'].get('status') == 'Stopped':
        return
    if (name in connected()) != (action == 'open'):
        return
    operation = lxd(path + '/exec', {
        'command': ['/usr/bin/python3', '-c', SCRIPT.read_text(), action],
        'wait-for-websocket': False, 'interactive': False,
    })['operation']
    result = lxd(operation + '/wait?timeout=16')['metadata']
    if result['status'] != 'Success' or result['metadata'].get('return') != 0:
        raise RuntimeError('Chrome session action failed')


def watch():
    seen = {}
    retries = {}
    retry_at = {}
    while True:
        try:
            active = connected()
        except (subprocess.SubprocessError, RuntimeError, OSError, ValueError):
            # An unreadable namespace is not evidence of a disconnect.
            time.sleep(1)
            continue
        for name in active | set(seen):
            try:
                if name in active:
                    if name not in seen or name in retries:
                        reconcile(name, 'open')
                    retry_at.pop(name, None)
                    retries.pop(name, None)
                    seen[name] = time.monotonic()
                elif time.monotonic() >= retry_at.get(name, seen[name] + GRACE):
                    reconcile(name, 'close')
                    del seen[name]
                    retry_at.pop(name, None)
                    retries.pop(name, None)
            except (subprocess.SubprocessError, RuntimeError, OSError, ValueError, KeyError) as error:
                print(name, error, flush=True)
                # The agent may have acted even if the response was lost.
                # Remember failed opens so a disconnect still triggers cleanup.
                now = time.monotonic()
                seen[name] = now
                retries[name] = min(6, retries.get(name, 0) + 1)
                retry_at[name] = now + min(60, 2 ** retries[name])
        time.sleep(1)


if __name__ == '__main__':
    watch()
