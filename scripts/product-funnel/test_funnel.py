import io
import json
import unittest

from funnel import aggregate, instant, read_rows

ROW = dict(domain="hanasand.com", method="GET", status=200, timestamp="2026-01-01T00:00:00Z",
           path="/demo?email=private@example.org", user_agent="private", referer="private")


class FunnelTest(unittest.TestCase):
    def test_formats_and_privacy(self):
        rows = [dict(ROW, path="/")] * 10 + [ROW] * 5
        for data in [json.dumps({"result": rows, "total": 99}, indent=2), json.dumps(rows),
                     "\n".join(json.dumps(r) for r in rows)]:
            result = aggregate(read_rows(io.StringIO(data)))
            self.assertEqual(result["volume_ratios"]["demo_per_100_home"], 50)
            self.assertNotIn("private", json.dumps(result))

    def test_scope_and_threshold(self):
        rows = [ROW] * 4 + [dict(ROW, **attrs) for attrs in [
            {"domain": "other.example"}, {"method": "POST"}, {"status": 302},
            {"status": 404}, {"path": "/demo/secret"}, {"path": "/unknown"},
        ]]
        result = aggregate(rows + [dict(ROW, path="/")] * 5)
        self.assertIsNone(result["requests"]["demo"])
        self.assertIsNone(result["volume_ratios"]["demo_per_100_home"])

    def test_bounds(self):
        start, end = instant(ROW["timestamp"]), instant("2026-01-02T01:00:00+01:00")
        rows = [ROW] * 5 + [dict(ROW, timestamp="2026-01-02T00:00:00Z")]
        self.assertEqual(aggregate(rows, start, end)["requests"]["demo"], 5)
        with self.assertRaises(ValueError):
            aggregate(rows, end, start)
        with self.assertRaises(ValueError):
            instant("2026-01-01")

    def test_unrecognized_payload(self):
        with self.assertRaises(KeyError):
            aggregate(read_rows(io.StringIO('{"error":"private"}')))
