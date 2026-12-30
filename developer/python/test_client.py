import io
import unittest
from unittest.mock import patch
from hanasand import Delivery


class ClientTest(unittest.TestCase):
    @patch("http.client.HTTPSConnection")
    def test_methods(self, http):
        c = Delivery("hdeploy_" + "a" * 64)
        for method, call in [("GET", c.status), ("PUT", lambda: c.configure(80, "/")),
                             ("POST", lambda: c.deploy("a"*40)), ("DELETE", c.clear)]:
            response = io.BytesIO(b'{"ok":true}')
            response.status = 200
            http.return_value.getresponse.return_value = response
            self.assertTrue(call()["ok"])
            self.assertEqual(http.return_value.request.call_args.args[0], method)
        with self.assertRaises(ValueError):
            c.deploy("main")
