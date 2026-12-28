"""Measure actual SPICE wheel-to-pixel time against scroll-test.html over a local socket."""
import argparse
import ctypes
import math
import statistics
import time

import gi

gi.require_version("SpiceClientGLib", "2.0")
from gi.repository import GLib, GObject, SpiceClientGLib as Spice


class Probe:
    def __init__(self, path, count=10, interval=600):
        self.count = count
        self.interval = interval
        self.loop = GLib.MainLoop()
        self.session = Spice.Session()
        self.session.props.unix_path = path
        self.inputs = None
        self.address = self.pitch = 0
        self.start = None
        self.samples = []
        self.unchanged = []
        GObject.Object.connect(self.session, "channel-new", self.channel)

    def channel(self, session, channel):
        if isinstance(channel, Spice.InputsChannel):
            self.inputs = channel
        elif isinstance(channel, Spice.DisplayChannel):
            for event, handler in (("primary-create", self.create), ("primary-destroy", self.destroy),
                                   ("invalidate", self.invalidate)):
                GObject.Object.connect(channel, "display-" + event, handler)
        else:
            return
        channel.connect()

    def create(self, channel, fmt, width, height, stride, shm, data):
        self.address = data if (width, height, stride) == (1280, 800, 5120) else 0
        self.pitch = stride

    def destroy(self, channel):
        self.address = 0
        if self.start is not None:
            self.loop.quit()

    def stripe(self):
        # SPICE owns this memory until primary-destroy. Sample outside the pointer.
        column = self.address + self.pitch * 400 + 610 * 4
        region = (ctypes.c_ubyte * (self.pitch * 200)).from_address(column)
        return bytes(region[::self.pitch])

    def ready(self):
        if not self.address or not self.inputs or not {121, 35}.issubset(self.stripe()):
            return True
        self.inputs.position(640, 400, 0, 0)
        self.inputs.button_press(1, 0)
        self.inputs.button_release(1, 0)
        GLib.timeout_add(5500, self.wheel)
        return False

    def wheel(self):
        if not self.address:
            self.loop.quit()
            return False
        self.unchanged.clear()
        self.before = self.stripe()
        self.start = time.monotonic()
        button = 5 if len(self.samples) // 20 % 2 == 0 else 4
        self.inputs.button_press(button, 0)
        self.inputs.button_release(button, 0)
        return False

    def invalidate(self, channel, x, y, width, height):
        if self.start is None or not self.address:
            return
        elapsed = (time.monotonic() - self.start) * 1000
        if not (x <= 610 < x + width and y < 600 and y + height > 400) or self.stripe() == self.before:
            self.unchanged.append(elapsed)
            return
        if self.unchanged:
            print(f"Unchanged stripe at {len(self.unchanged)} invalidations, "
                  f"first {self.unchanged[0]:.2f} ms, last {self.unchanged[-1]:.2f} ms")
        self.start = None
        self.samples.append(elapsed)
        print(f"Scroll {len(self.samples)}: {elapsed:.2f} ms", flush=True)
        if len(self.samples) == self.count:
            self.loop.quit()
        else:
            GLib.timeout_add(self.interval, self.wheel)

    def run(self):
        self.session.connect()
        GLib.timeout_add(500, self.ready)
        GLib.timeout_add_seconds(110 + math.ceil(self.count * (self.interval / 1000 + 1)), self.loop.quit)
        self.loop.run()
        self.session.disconnect()
        if len(self.samples) != self.count:
            raise SystemExit("Incomplete scroll test")
        p95 = sorted(self.samples)[math.ceil(self.count * .95) - 1]
        print(f"P95 {p95:.2f} ms")
        print(f"Median {statistics.median(self.samples):.2f} ms, max {max(self.samples):.2f} ms", flush=True)
        if max(self.samples) >= 20:
            raise SystemExit("Scroll latency exceeded the 20 ms budget")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("socket")
    parser.add_argument("--samples", type=int, default=10)
    parser.add_argument("--interval", type=int, default=600, help="Milliseconds after each changed frame")
    args = parser.parse_args()
    if args.samples < 1 or args.interval < 0:
        parser.error("Provide a positive sample count and nonnegative interval")
    Probe(args.socket, args.samples, args.interval).run()
