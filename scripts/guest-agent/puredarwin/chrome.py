"""Configure the trusted Argon desktop for Chrome with software rendering."""
import ctypes as c
from hashlib import sha256
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import tarfile
import fcntl

app = Path('/Applications/Google Chrome.app')
archive = Path('/etc/hanasand-lxd/chrome.tgz')
lock = open('/var/root/.chrome-install.lock', 'w')
fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
if not app.exists():
    digest = sha256()
    with archive.open('rb') as source:
        for chunk in iter(lambda: source.read(1048576), b''):
            digest.update(chunk)
    if digest.hexdigest() != '279f7c9175525bc46f6eeb42ea76fbab9323fd74336db85416520abe175e1b83':
        raise SystemExit('Chrome archive mismatch')
    staging = Path('/var/root/.chrome-staging')
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(mode=0o700)
    try:
        with tarfile.open(archive, 'r:gz') as bundle:
            bundle.extractall(staging, filter='data')
        (staging / app.name).rename(app)
    finally:
        shutil.rmtree(staging)
if not os.access(app / 'Contents/MacOS/Google Chrome', os.X_OK):
    raise SystemExit('Missing Chrome executable')
archive.unlink(missing_ok=True)

launcher = Path('/Applications/Chrome.app')
contents = launcher / 'Contents'
exe = contents / 'MacOS/Chrome'
exe.parent.mkdir(parents=True, exist_ok=True)
(contents / 'Resources').mkdir(exist_ok=True)
shutil.copyfile(app / 'Contents/Resources/app.icns', contents / 'Resources/app.icns')
identifier = b'com.hanasand.Chrome'
(contents / 'Info.plist').write_bytes(plistlib.dumps(dict(
    CFBundleName='Chrome', CFBundleExecutable='Chrome', CFBundleIconFile='app.icns',
    CFBundleIdentifier=identifier.decode(), CFBundlePackageType='APPL',
    CFBundleURLTypes=[dict(CFBundleURLSchemes=['http', 'https'])])))
exe.write_text("""#!/bin/sh
restore=
if [ -f "$HOME/Library/Caches/.hanasand-restore-chrome" ]; then restore=--restore-last-session; fi
exec "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --no-first-run --disable-gpu --disable-gpu-compositing --disable-smooth-scrolling $restore -- "$@"
""")
exe.chmod(0o755)
os.setgroups([])
os.setgid(20)
os.setuid(501)
os.chdir('/Users/user')
os.environ.update(HOME='/Users/user', USER='user', LOGNAME='user')
ls = c.CDLL('/System/Library/Frameworks/CoreServices.framework/CoreServices')
cf = c.CDLL('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
cf.CFStringCreateWithCString.restype = c.c_void_p


def string(value):
    return c.c_void_p(cf.CFStringCreateWithCString(None, value, 0x08000100))


handler = string(identifier)
ls.LSCopyDefaultHandlerForURLScheme.restype = c.c_void_p
for scheme in (b'http', b'https'):
    key = string(scheme)
    if ls.LSSetDefaultHandlerForURLScheme(key, handler):
        raise SystemExit('Cannot register Chrome')
    actual = ls.LSCopyDefaultHandlerForURLScheme(key)
    if not actual or not cf.CFEqual(c.c_void_p(actual), handler):
        raise SystemExit('Chrome handler verification failed')
for pref, path in [('KeptApps', str(launcher)), ('RemovedApps', '/Applications/Ladybird.app')]:
    domain = 'org.puredarwin.Dock'
    current = subprocess.run(['defaults','read',domain,pref],capture_output=True)
    if path.encode() not in current.stdout:
        subprocess.run(['defaults','write',domain,pref,'-array-add',path],check=True)
