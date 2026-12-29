import json
import sys
import tempfile
import unittest
from unittest.mock import patch

import deliver

REPORT = dict(start=0, end=604800000, metrics=[
    dict(label=label, now=2, before=1) for label in deliver.LABELS
])
CONFIG = dict(
    SLACK_URL="https://hooks.slack.com/services/secret",
    TEAMS_URL="https://example.environment.api.powerplatform.com/run?sig=secret",
    JIRA_SITE="test", JIRA_PROJECT="TEST", JIRA_TOKEN="secret", JIRA_EMAIL="test@example.com",
    GITHUB_REPOSITORY="test/demo", GITHUB_TOKEN="secret",
    SPLUNK_URL="https://example.com:8088/services/collector/event", SPLUNK_TOKEN="secret",
)


class Delivery(unittest.TestCase):
    @patch("deliver.http.client.HTTPSConnection")
    def test_post(self, connect):
        conn = connect.return_value
        response = conn.getresponse.return_value
        response.status = 200
        for target, field in zip(deliver.TARGETS, ["text", "attachments", "fields", "title", "event"]):
            response.read.return_value = b"ok" if target == "slack" else b'{"code":0}'
            clean = deliver.validate(dict(REPORT, vendors=["private"]))
            deliver.send(target, clean, CONFIG)
            method, path, body, headers = conn.request.call_args.args
            self.assertEqual("POST", method)
            self.assertIn(field, json.loads(body))
            self.assertNotIn(b"private", body)
            self.assertNotIn(b"secret", body)
            self.assertEqual("Authorization" in headers, target in ("github", "jira", "splunk"))
            if target == "teams":
                self.assertEqual(path, "/run?sig=secret")
        self.assertEqual(5, conn.request.call_count)

    @patch("deliver.http.client.HTTPSConnection")
    def test_redirect_is_not_followed(self, connect):
        connect.return_value.getresponse.return_value.status = 307
        with self.assertRaises(ValueError):
            deliver.send("github", REPORT, CONFIG)
        connect.return_value.request.assert_called_once()

    @patch("deliver.http.client.HTTPSConnection")
    def test_default_offline(self, connect):
        with tempfile.NamedTemporaryFile() as f:
            f.write(json.dumps(REPORT).encode())
            f.flush()
            with patch.object(sys, "argv", ["deliver.py", "teams", f.name]), patch("builtins.print"):
                self.assertEqual(0, deliver.main())
        connect.assert_not_called()

    def test_bad_inputs(self):
        for data in [dict(REPORT, end=12), dict(REPORT, metrics=[]),
                     dict(REPORT, metrics=[dict(row, now=True) for row in REPORT["metrics"]])]:
            with self.assertRaises(ValueError):
                deliver.validate(data)
        for url in ["http://hooks.slack.com/test", "https://hooks.slack.com@example.com/test"]:
            with self.assertRaises(ValueError):
                deliver.destination("slack", dict(SLACK_URL=url))
