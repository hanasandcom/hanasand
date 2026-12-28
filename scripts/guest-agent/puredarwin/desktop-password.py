"""Run on Inspur for a newly provisioned PureDarwin VM with an unset password."""
import re
import secrets
import subprocess
import sys

# Run over the authenticated LXD agent. The credential travels only on stdin.
GUEST = r"""
import plistlib, socket, struct, sys, os, signal, subprocess
password = sys.stdin.buffer.read().strip()
if not 16 <= len(password) <= 128:
    sys.exit(1)

def request(**fields):
    def chunk(b):
        return struct.pack('<I', len(b)) + b
    with socket.socket(socket.AF_UNIX) as sock:
        sock.settimeout(8)
        sock.connect('/var/run/pdaccountsd.sock')
        sock.sendall(struct.pack('<I', len(fields)) + b''.join(
            chunk(key.encode()) + chunk(value) for key, value in fields.items()))
        with sock.makefile('rb') as f:
            def number():
                return struct.unpack('<I', f.read(4))[0]
            def read():
                return f.read(number())
            result = dict((read(), read()) for _ in range(number()))
            if result.get(b'status') != b'ok':
                sys.exit(1)

with open('/var/db/dslocal/nodes/Default/users/user.plist', 'rb') as f:
    account = plistlib.load(f)
if 'passwd' not in account and 'ShadowHashData' not in account:
    request(op=b'passwd', user=b'user', new=password)
request(op=b'verify_password', user=b'user', password=password)
marker = '/var/db/.AppleSetupDone'
if os.path.exists(marker):
    sys.exit(0)
with open(marker, 'xb'):
    pass
# Refresh only the initial setup prompt. argon-session respawns it.
for row in subprocess.check_output(['ps','-axo','pid=,comm=']).splitlines():
    parts = row.split(None, 1)
    if len(parts) == 2 and parts[1] == b'/System/Library/CoreServices/loginwindow.app/Contents/MacOS/loginwindow':
        os.kill(int(parts[0]), signal.SIGTERM)
"""

def main(name):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9.-]{0,62}', name):
        raise ValueError('Invalid instance name')

    def config(key):
        return subprocess.check_output(['lxc','config','get',name,'user.hanasand.'+key]).strip()

    if config('desktop') != b'argon':
        raise ValueError('Expected an Argon desktop')
    password = config('sudo_password')
    if not password:
        password = secrets.token_hex(24).encode()
        subprocess.run(['lxc','config','set',name,'user.hanasand.sudo_password','-'],
                       input=password, check=True)
        if config('sudo_password') != password:
            raise RuntimeError('Credential storage failed')
    result = subprocess.run(['lxc','exec',name,'--mode','non-interactive','--',
                             '/usr/bin/python3','-c',GUEST],input=password,timeout=15)
    if result.returncode:
        sys.exit(result.returncode)
    subprocess.run(['lxc','config','set',name,'user.hanasand.disk_login=user',
                    'user.hanasand.desktop_password=ready'],check=True)

if __name__ == '__main__':
    main(sys.argv[1])
