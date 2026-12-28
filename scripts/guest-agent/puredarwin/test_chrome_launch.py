from pathlib import Path
import os
import runpy
import subprocess
import unittest
from unittest.mock import patch


class ChromeLauncher(unittest.TestCase):
    def launch(self, code, tiles=True):
        path = Path(__file__).with_name("chrome-launch.py")
        with patch.dict(os.environ, HOME="/nonexistent"), patch("os.execv") as launch, \
                patch("builtins.open"), patch("hashlib.file_digest") as digest, \
                patch("subprocess.run") as probe, patch("sys.argv", ["Chrome", "--example"]):
            os.environ.pop("PD_SCROLLER_STYLE", None)
            os.environ["PD_TILES"] = "1"
            config = runpy.run_path(str(path))
            libraries = list(config["TILE_LIBRARIES"].values())
            if not tiles:
                libraries[-1] = "stock"
            digest.return_value.hexdigest.side_effect = [*config["DRIVERS"].values(), *libraries]
            if isinstance(code, Exception):
                probe.side_effect = code
            else:
                probe.return_value.returncode = code
            runpy.run_path(str(path), run_name="__main__")
            self.assertEqual(os.environ.get("PD_SCROLLER_STYLE"), "legacy" if code == 0 else None)
            self.assertEqual(os.environ.get("PD_TILES"), "1" if code == 0 and tiles else None)
            if probe.called:
                self.assertEqual(probe.call_args.kwargs["env"]["VN_PERF"], "no_fence_feedback,no_multi_ring")
                if code == 0:
                    self.assertEqual(os.environ["VN_PERF"], probe.call_args.kwargs["env"]["VN_PERF"])
            args = launch.call_args.args[1]
            self.assertEqual(args[-2:], ["--", "--example"])
            return args

    def test_present(self):
        args = self.launch(0)
        self.assertIn("--use-angle=metal", args)
        self.assertIn("--enable-gpu-rasterization", args)
        self.assertNotIn("--disable-gpu-rasterization", args)

    def test_stock_compositor(self):
        args = self.launch(0, tiles=False)
        self.assertIn("--use-angle=metal", args)
        self.assertIn("--enable-gpu-rasterization", args)

    def test_software(self):
        for code in [1, 2, FileNotFoundError(), subprocess.TimeoutExpired("probe", 5)]:
            self.assertIn("--disable-gpu", self.launch(code))
