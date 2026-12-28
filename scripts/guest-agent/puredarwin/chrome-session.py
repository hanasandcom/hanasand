"""Run via the Argon guest agent. Only manage the default desktop profile."""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

os.setgroups([])
os.setgid(20)
os.setuid(501)
os.chdir('/Users/user')
os.environ.update(HOME='/Users/user', USER='user', LOGNAME='user',
                  XDG_RUNTIME_DIR='/var/run/user/501', WAYLAND_DISPLAY='wayland-0')
exe = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
marker = Path('Library/Caches/.hanasand-restore-chrome')


def browsers():
    rows = subprocess.check_output(['/bin/ps', '-axo', 'uid,pid,command'], text=True)
    for row in rows.splitlines():
        fields = row.split(None, 2)
        if len(fields) == 3 and fields[0] == '501':
            command = fields[2]
            if (command + ' ').startswith(exe + ' ') and '--user-data-dir' not in command:
                yield int(fields[1])


action = sys.argv[1]
if action == 'close':
    targets = list(browsers())
    if targets:
        marker.touch()
        for pid in targets:
            os.kill(pid, signal.SIGTERM)
        for _ in range(40):
            if not list(browsers()):
                break
            time.sleep(.25)
        else:
            raise SystemExit('Chrome is still closing')
elif action == 'open' and marker.exists():
    if not list(browsers()):
        subprocess.Popen(['/Applications/Chrome.app/Contents/MacOS/Chrome'],
                         start_new_session=True, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(3)
        if not list(browsers()):
            raise SystemExit('Chrome failed to restart')
    marker.unlink()
