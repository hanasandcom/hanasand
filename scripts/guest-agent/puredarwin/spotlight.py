"""Install a Dock shortcut to the native Lookout panel."""
import os
import plistlib
import subprocess
from pathlib import Path

app = Path('/Applications/Spotlight.app')
contents = app / 'Contents'
exe = contents / 'MacOS/Spotlight'
exe.parent.mkdir(parents=True, exist_ok=True)
(contents / 'Resources').mkdir(exist_ok=True)
(contents / 'Info.plist').write_bytes(plistlib.dumps(dict(
    CFBundleName='Spotlight', CFBundleExecutable='Spotlight',
    CFBundleIdentifier='com.hanasand.Spotlight', CFBundlePackageType='APPL',
    CFBundleIconFile='AppIcon.icns')))
exe.write_text("""#!/usr/bin/python3
import ctypes
ctypes.CDLL(None).notify_post(b'org.puredarwin.lookout.toggle')
""")
exe.chmod(0o755)
os.setgroups([])
os.setgid(20)
os.setuid(501)
os.environ.update(HOME='/Users/user', USER='user', LOGNAME='user')
domain = 'org.puredarwin.Dock'
kept = subprocess.run(['defaults','read',domain,'KeptApps'],capture_output=True)
if bytes(app) not in kept.stdout:
    subprocess.run(['defaults','write',domain,'KeptApps','-array-add',str(app)],check=True)
