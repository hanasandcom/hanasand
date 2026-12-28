"""Install a local build only on the known Argon framework revision."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys

guest = """
from pathlib import Path
from hashlib import sha256
import os, sys, ctypes
target = Path('/System/Library/Frameworks/VideoToolbox.framework/Versions/A/VideoToolbox')
candidate = Path('/var/root/VideoToolbox.new')
if sha256(candidate.read_bytes()).hexdigest() != sys.argv[1]:
    raise SystemExit('Invalid framework transfer')
if sha256(target.read_bytes()).hexdigest() != '59f498b6f2e2ab59b3fbc6358ae7c37dc130dded53a8b3f73b4abf9a7ea40370':
    candidate.unlink()
    raise SystemExit(0)
candidate.chmod(0o755)
if not ctypes.c_void_p.in_dll(ctypes.CDLL(str(candidate)), 'kVTVideoEncoderSpecification_EncoderID').value:
    raise SystemExit('Missing encoder ID')
os.replace(candidate, target)
"""
vm = sys.argv[1]
artifact = Path(__file__).with_name('VideoToolbox')
digest = sha256(artifact.read_bytes()).hexdigest()
subprocess.run(['lxc','file','push','--uid=0','--gid=0',str(artifact),vm+'/var/root/VideoToolbox.new'],check=True,timeout=15)
subprocess.run(['lxc','exec',vm,'--','/usr/bin/python3','-c',guest,digest],check=True,timeout=15)
