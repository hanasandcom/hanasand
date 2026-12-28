"""Install the bundled Dock theme on an Argon VM through LXD."""
import pathlib
import subprocess
import sys
import tempfile
import zipfile

GUEST = """
from pathlib import Path
import os, struct, zipfile, hashlib
apps = {
    'files': '/System/Library/CoreServices/Finder',
    'spotlight': 'Spotlight',
    'web': 'Ladybird', 'imageviewer': 'Image Viewer', 'texteditor': 'Text Editor',
    'calculator': 'Calculator', 'settings': 'Settings',
    **{name.lower(): 'Utilities/' + name for name in
       ('Terminal', 'Activity', 'Logs', 'Screenshot', 'Disks')}
}
dock = Path('/System/Library/CoreServices/Dock.app/Contents/Resources')
with zipfile.ZipFile('/var/root/hanasand-icons.zip') as bundle:
    executable = dock.parent / 'MacOS/Dock'
    old = executable.read_bytes()
    new = bundle.read('Dock')
    if old != new:
        if hashlib.sha256(old).hexdigest() != '028d0a6943ee0b1ac320fa68512f7eab83a918b181b549a89acaef9fd948df4e':
            raise SystemExit('Unknown Argon Dock revision')
        Path('/var/root/Dock.original').write_bytes(old)
        tmp = executable.with_suffix('.hanasand-new')
        tmp.write_bytes(new)
        tmp.chmod(0o755)
        os.replace(tmp, executable)
    for key in [*apps, 'maps', 'trash']:
        data = bundle.read(key+'.png')
        if key == "spotlight":
            icon = Path("/Applications/Spotlight.app/Contents/Resources/AppIcon.icns")
            icon.write_bytes(struct.pack(">4sI4sI", b"icns", len(data)+16, b"ic08", len(data)+8) + data)
            icon.chmod(0o644)
        paths = [dock / (key+'.png')]
        if key in apps:
            paths.append(Path('/Applications') / (apps[key]+'.app/Contents/Resources/AppIcon.png'))
        for path in paths:
            if (path.is_file() and path.read_bytes() != data) or (key == "spotlight" and path.name == "AppIcon.png" and not path.exists()):
                tmp = path.with_suffix('.hanasand-new')
                with tmp.open('xb') as f:
                    f.write(data)
                tmp.chmod(0o644)
                os.replace(tmp, path)
Path('/var/root/hanasand-icons.zip').unlink()
"""

def install(vm):
    with tempfile.NamedTemporaryFile() as temp:
        with zipfile.ZipFile(temp, 'w') as bundle:
            bundle.write(pathlib.Path(__file__).with_name("Dock"), "Dock")
            for icon in pathlib.Path(__file__).with_name('icons').glob('*.png'):
                bundle.write(icon, icon.name)
        subprocess.run(['lxc','file','push',temp.name,vm+'/var/root/hanasand-icons.zip'],check=True,timeout=30)
    subprocess.run(['lxc','exec',vm,'--','/usr/bin/python3','-c',GUEST],check=True,timeout=30)

if __name__ == '__main__':
    install(sys.argv[1])
