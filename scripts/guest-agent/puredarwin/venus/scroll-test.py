"""Measure local wheel-to-pixel latency on an isolated QEMU Unix VNC socket."""
import socket, struct, time, sys, statistics, subprocess
s = socket.socket(socket.AF_UNIX)
s.settimeout(6)
s.connect(sys.argv[1])

def read(n):
    b = bytearray()
    while len(b) < n:
        part = s.recv(n - len(b))
        if not part:
            raise EOFError
        b.extend(part)
    b = bytes(b)
    if len(b) != n:
        raise EOFError
    return b
assert read(12) == b'RFB 003.008\n'
s.sendall(b'RFB 003.008\n')
assert 1 in read(read(1)[0])
s.sendall(b'\x01')
assert read(4) == bytes(4)
s.sendall(b'\x01')
w, h = struct.unpack('>HH', read(4))
read(16)
read(int.from_bytes(read(4), 'big'))
assert (w, h) == (1280, 800)
s.sendall(struct.pack('>BxxxBBBBHHHBBBxxx', 0, 32, 24, 0, 1, 255, 255, 255, 0, 8, 16))
bufdata = bytearray(w * h * 4)

def frame(small=False):
    s.sendall(struct.pack('>BBHHHH', 3, 0, *((608, 400, 8, 200) if small else (0, 0, w, h))))
    data = bufdata
    while True:
        kind = read(1)[0]
        if kind == 2:
            continue
        if kind == 3:
            read(3)
            read(int.from_bytes(read(4), 'big'))
            continue
        assert kind == 0, kind
        read(1)
        for i in range(int.from_bytes(read(2), 'big')):
            x, y, a, b, e = struct.unpack('>HHHHI', read(12))
            assert e == 0
            buf = read(a * b * 4)
            for j in range(b):
                pos = ((y + j) * w + x) * 4
                data[pos:pos + a * 4] = buf[j * a * 4:(j + 1) * a * 4]
        return data

def wheel():
    for btn in [16, 0]:
        s.sendall(struct.pack('>BBHH', 5, btn, w // 2, h // 2))

def stripe(d):
    return d[4 * (400 * w + 610):4 * (600 * w + 610):w * 4]

def save(d):
    rgb = bytearray(w * h * 3)
    for i in range(3):
        rgb[i::3] = d[i::4]
    open('scroll-frame.ppm', 'wb').write(('P6\n%d %d\n255\n' % (w, h)).encode() + rgb)
for _ in range(32):
    data = frame()
    save(data)
    if data.count(bytes.fromhex('2b6179')) > 30000 and data.count(bytes.fromhex('9db523')) > 30000:
        break
    time.sleep(2)
else:
    raise SystemExit('No test stripes displayed')
pixels = data.count(bytes.fromhex('ff3399'))
print('WebGL pixels', pixels, flush=True)
for btn in [0, 1, 0]:
    s.sendall(struct.pack('>BBHH', 5, btn, w // 2, h // 2))
    time.sleep(0.1)
time.sleep(15)
if len(sys.argv) == 4:
    gpu, baseline = sys.argv[2:]
    free = int(subprocess.check_output([
        'nvidia-smi', '-i', gpu, '--query-gpu=memory.free', '--format=csv,noheader,nounits'
    ]))
    print('GPU memory in use above baseline (MiB)', int(baseline) - free, flush=True)
    if free >= int(baseline):
        raise SystemExit('No GPU allocation observed while connected')
t = time.monotonic()
for _ in range(30):
    frame(True)
print('capture mean ms', (time.monotonic() - t) * 1000 / 30, flush=True)
vals = []
for _ in range(10):
    before = stripe(frame(True))
    print('send', time.time(), flush=True)
    start = time.monotonic()
    wheel()
    while time.monotonic() - start < 3:
        if stripe(frame(True)) != before:
            vals.append(round((time.monotonic() - start) * 1000, 1))
            break
    time.sleep(0.55)
print('wheel to changed framebuffer in ms', vals, 'timeouts', 10 - len(vals), flush=True)
save(frame())
s.close()
if vals:
    print('median ms', statistics.median(vals))
if len(vals) != 10 or max(vals) >= 20 or (not pixels):
    raise SystemExit('Scroll or WebGL test failed')
