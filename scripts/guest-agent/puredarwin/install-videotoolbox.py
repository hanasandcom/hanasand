"""Install a local build only on the known Argon framework revision."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

guest = """
from pathlib import Path
from hashlib import sha256
import os, sys, ctypes
name, digest, previous = sys.argv[1:]
target = Path(f'/System/Library/Frameworks/{name}.framework/Versions/A/{name}')
candidate = Path(f'/var/root/{name}.new')
if sha256(candidate.read_bytes()).hexdigest() != digest:
    raise SystemExit('Invalid framework transfer')
current = sha256(target.read_bytes()).hexdigest()
if current == digest:
    candidate.unlink()
    raise SystemExit(0)
if current != previous:
    raise SystemExit('Unexpected framework revision')
candidate.chmod(0o755)
library = ctypes.CDLL(str(candidate))
if name == 'VideoToolbox' and not ctypes.c_void_p.in_dll(library, 'kVTVideoEncoderSpecification_EncoderID').value:
    raise SystemExit('Missing encoder ID')
os.replace(candidate, target)
"""
vm = sys.argv[1]
for name, previous in {
    'VideoToolbox': '59f498b6f2e2ab59b3fbc6358ae7c37dc130dded53a8b3f73b4abf9a7ea40370',
    'CoreText': '58d40d8d015d4f0d7a6852c62808262233ae3b11f4e7ac95ae7fec664043fbf1',
}.items():
    artifact = Path(__file__).with_name(name)
    digest = sha256(artifact.read_bytes()).hexdigest()
    subprocess.run(['lxc','file','push','--uid=0','--gid=0',str(artifact),
                    vm+f'/var/root/{name}.new'],check=True,timeout=15)
    subprocess.run(['lxc','exec',vm,'--','/usr/bin/python3','-c',guest,name,digest,previous],
                   check=True,timeout=15)
