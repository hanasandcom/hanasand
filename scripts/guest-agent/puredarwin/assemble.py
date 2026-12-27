"""Build from an extracted trusted PureDarwin release and preserve its load order."""
import argparse
from pathlib import Path
import plistlib
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('kc_builder')
parser.add_argument('base', type=Path)
parser.add_argument('plugins', type=Path)
parser.add_argument('output')
parser.add_argument('--driver', type=Path)
args = parser.parse_args()
data = (args.base / 'original.kc').read_bytes()
index = data.index(b'<key>_PrelinkInfoDictionary')
plist = data[data.rindex(b'<plist', 0, index):data.index(b'</plist>', index)+8]
command = [args.kc_builder, '-kernel', args.base / 'kernel']
for item in plistlib.loads(plist)['_PrelinkInfoDictionary']:
    name = Path(item['_PrelinkBundlePath']).name
    assert name.endswith('.kext')
    if (args.plugins / name).is_dir():
        command.extend(['-codeless', args.plugins / name])
    else:
        command.extend(['-kext', args.base / 'Extensions' / name])
if args.driver:
    # kc-tools emits fileset entries for only the first 64 extensions.
    index = command.index(args.base / 'Extensions' / 'IOVirtIOFamily.kext') + 1
    command[index:index] = ['-kext', args.driver]
subprocess.run(command + ['-o', args.output], check=True)
