from pathlib import Path
import os
import runpy
import subprocess
import unittest
from unittest.mock import patch


class ChromeLauncher(unittest.TestCase):
    def launch(self, code):
        path = Path(__file__).with_name("chrome-launch.py")
        with patch.dict(os.environ, HOME="/nonexistent"), patch("os.execv") as launch, \
                patch("builtins.open"), patch("hashlib.file_digest") as digest, \
                patch("subprocess.run") as probe, patch("sys.argv", ["Chrome", "--example"]):
            os.environ.pop("PD_SCROLLER_STYLE", None)
            drivers = runpy.run_path(str(path))["DRIVERS"]
            digest.return_value.hexdigest.side_effect = drivers.values()
            if isinstance(code, Exception):
                probe.side_effect = code
            else:
                probe.return_value.returncode = code
            runpy.run_path(str(path), run_name="__main__")
            self.assertEqual(os.environ.get("PD_SCROLLER_STYLE"), "legacy" if code == 0 else None)
            args = launch.call_args.args[1]
            self.assertEqual(args[-2:], ["--", "--example"])
            return args

    def test_present(self):
        self.assertIn("--use-angle=metal", self.launch(0))

    def test_software(self):
        for code in [1, 2, FileNotFoundError(), subprocess.TimeoutExpired("probe", 5)]:
            self.assertIn("--disable-gpu", self.launch(code))
