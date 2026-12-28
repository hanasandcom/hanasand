"""Install the bundled Dock theme on an Argon VM through LXD."""
import pathlib
import subprocess
import sys
import tempfile
import zipfile

GUEST = """
from pathlib import Path
import os, struct, zipfile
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
            for icon in pathlib.Path(__file__).with_name('icons').glob('*.png'):
                bundle.write(icon, icon.name)
        subprocess.run(['lxc','file','push',temp.name,vm+'/var/root/hanasand-icons.zip'],check=True,timeout=30)
    subprocess.run(['lxc','exec',vm,'--','/usr/bin/python3','-c',GUEST],check=True,timeout=30)

if __name__ == '__main__':
    install(sys.argv[1])
