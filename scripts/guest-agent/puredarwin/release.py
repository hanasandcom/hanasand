"""Reproduce the Inspur December 26 Argon kernel before adding the drivers."""
import hashlib
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile


def kernel_from_collection(layout, collection):
    # The OS ships the Dec 18 standalone kernel with a newer EFI fileset.
    # Use the older Mach-O layout only to restore the standalone load commands.
    if hashlib.sha256(layout).hexdigest() != '71cb04708dbc27a458cf1e595e53faa98fa5ab75d3f8f928169527a097ff126d':
        raise ValueError('Unsupported standalone kernel layout')
    if hashlib.sha256(collection).hexdigest() != '0dcbb9c1af250d8800a74a2b2c0527195d6fd551cffd252c0c7c871d82127583':
        raise ValueError('Unsupported EFI kernel collection')
    data = bytearray(collection)
    end = 32 + struct.unpack_from('<I', layout, 20)[0]
    old = 32 + struct.unpack_from('<I', data, 20)[0]
    data[:32] = layout[:32]
    data[end:old] = bytes(old-end)
    pos = 32
    while pos < end:
        command, size = struct.unpack_from('<II', layout, pos)
        if struct.unpack_from('<II', data, pos) != (command, size):
            raise ValueError('Incompatible load commands')
        if command == 0x19:  # LC_SEGMENT_64
            name = layout[pos+8:pos+24].rstrip(b'\0')
            if name.startswith(b'__PRELINK'):
                data[pos:pos+size] = layout[pos:pos+size]
            elif name == b'__DATA_CONST':
                data[pos+32:pos+40] = layout[pos+32:pos+40]
            elif name == b'__LINKEDIT':
                data[pos+24:pos+32] = layout[pos+24:pos+32]
                offset = struct.unpack_from('<Q', data, pos+40)[0]
                linkedit = pos
        elif command == 2:  # LC_SYMTAB
            strings, length = struct.unpack_from('<II', data, pos+16)
            last = strings + length
            for field in (32, 48):
                struct.pack_into('<Q', data, linkedit+field, last-offset)
        pos += size
    return data[:last]


def build(builder, base, plugins, driver, output, gpu_driver=None, installed=None):
    base = Path(base).resolve()
    original = (base / 'original.kc').read_bytes()
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        (root / 'original.kc').symlink_to(base / 'original.kc')
        (root / 'Extensions').symlink_to(base / 'Extensions')
        (root / 'kernel').write_bytes(kernel_from_collection((base / 'kernel').read_bytes(), original))
        kpis = shutil.copytree(plugins, root / 'PlugIns')
        for path in kpis.glob('*.kext/Info.plist'):
            text = path.read_text().replace('###KERNEL_VERSION_LONG###', '25.5.0')
            path.write_text(text.replace('###KERNEL_VERSION_SHORT###', '25.5'))
        command = [sys.executable, Path(__file__).with_name('assemble.py'), builder, root, kpis]
        baseline = root / 'baseline.kc'
        subprocess.run(command + [baseline], check=True)
        if baseline.read_bytes() != original:
            raise ValueError('Unmodified collection did not reproduce the release')
        if gpu_driver is not None:
            if installed is None:
                raise ValueError('Supply the original guest EFI kernel with the GPU driver')
            current = root / 'current.kc'
            subprocess.run(command + [current, '--driver', driver], check=True)
            if current.read_bytes() != Path(installed).read_bytes():
                raise ValueError('Installed kernel does not match this release and vsock driver')
            extensions = root / 'Extensions'
            extensions.unlink()
            extensions.mkdir()
            for path in (base / 'Extensions').iterdir():
                source = Path(gpu_driver).resolve(strict=True) if path.name == 'IOVirtIOGPU.kext' else path
                (extensions / path.name).symlink_to(source)
            if not (extensions / 'IOVirtIOGPU.kext').is_dir():
                raise ValueError('Missing IOVirtIOGPU extension')
        subprocess.run(command + [output, '--driver', driver], check=True)


if __name__ == '__main__':
    build(*sys.argv[1:])
