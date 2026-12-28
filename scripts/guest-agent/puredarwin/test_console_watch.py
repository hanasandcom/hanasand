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

    def test_retry_close(self):
        self.assertEqual(self.simulate([{"vm"}, set(), set()]), [
            call("vm", "open"), call("vm", "close"), call("vm", "close")])

    def test_reconnect_after_lost_ack(self):
        self.assertEqual(self.simulate([{"vm"}, set(), {"vm"}]), [
            call("vm", "open"), call("vm", "close"), call("vm", "open")])
