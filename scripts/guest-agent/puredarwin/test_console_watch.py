import runpy
import unittest
from pathlib import Path
from unittest.mock import Mock, call, patch


class ConsoleWatch(unittest.TestCase):
    def simulate(self, viewers):
        watch = runpy.run_path(str(Path(__file__).with_name("console-watch.py")))["watch"]
        reconcile = Mock(side_effect=[None, RuntimeError("timeout"), None])
        with patch.dict(watch.__globals__, connected=Mock(side_effect=viewers),
                        reconcile=reconcile, time=Mock(monotonic=Mock(side_effect=[0, 13, 14, 27, 28]))):
            with self.assertRaises(StopIteration):
                watch()
        return reconcile.call_args_list

    def test_container_viewer(self):
        mod = runpy.run_path(str(Path(__file__).with_name("console-watch.py")))
        row = f"0: 03 0 0 01 03 12 {mod['ROOT']}/logs/desktop/qemu.spice"
        with patch("subprocess.run", return_value=Mock(returncode=0, stdout="123")), \
                patch.object(Path, "read_text", side_effect=["", row, "", ""]):
            self.assertEqual(mod["connected"](), {"desktop"})
            self.assertEqual(mod["connected"](), set())

    def test_retry_close(self):
        self.assertEqual(self.simulate([{"vm"}, set(), set()]), [
            call("vm", "open"), call("vm", "close"), call("vm", "close")])

    def test_reconnect_after_lost_ack(self):
        self.assertEqual(self.simulate([{"vm"}, set(), {"vm"}]), [
            call("vm", "open"), call("vm", "close"), call("vm", "open")])

    def test_lost_open_ack_still_closes(self):
        watch = runpy.run_path(str(Path(__file__).with_name("console-watch.py")))["watch"]
        reconcile = Mock(side_effect=[RuntimeError("lost"), None])
        with patch.dict(watch.__globals__, connected=Mock(side_effect=[{"vm"}, set()]),
                        reconcile=reconcile, time=Mock(monotonic=Mock(side_effect=[0, 4]))):
            with self.assertRaises(StopIteration):
                watch()
        self.assertEqual(reconcile.call_args_list, [call("vm", "open"), call("vm", "close")])

    def test_close_retries_beyond_four_failures(self):
        watch = runpy.run_path(str(Path(__file__).with_name("console-watch.py")))["watch"]
        reconcile = Mock(side_effect=[None] + [RuntimeError("lost")] * 4 + [None])
        clock = Mock(monotonic=Mock(side_effect=range(0, 1000, 70)))
        with patch.dict(watch.__globals__, connected=Mock(side_effect=[{"vm"}] + [set()] * 5),
                        reconcile=reconcile, time=clock):
            with self.assertRaises(StopIteration):
                watch()
        self.assertEqual(reconcile.call_args_list, [call("vm", "open")] + [call("vm", "close")] * 5)
