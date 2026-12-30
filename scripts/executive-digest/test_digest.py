import tempfile
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import digest


class TestDigest(unittest.TestCase):
    def test_counts(self):
        end = datetime(2026, 8, 15, tzinfo=timezone.utc)
        rows = [{"firstSeenAt": f"2026-08-{day:02d}T00:00:00Z", "reviewState": "open",
                 "severity": "high", "victim": "private"} for day in (1, 8, 9, 15)]
        rows.append({"reviewState": "false_positive"})
        result = digest.digest(rows, end, 7)
        self.assertIn("High or critical · 2 (previously 1)", result)
        self.assertNotIn("private", result)

    @patch("digest.get_page")
    @patch("digest.send")
    @patch("builtins.print")
    def test_preview_and_scope(self, output, send, page):
        env = {"DIGEST_ORG": "tenant", "DIGEST_API_KEY": "mock"}
        page.return_value = {"meta": {"organizationId": "tenant"}, "data": [],
                             "pagination": {"page": 1, "total": 0, "nextPage": None}}
        digest.run(30, False, env)
        output.assert_called_once()
        page.return_value["pagination"]["total"] = 1
        with self.assertRaises(ValueError):
            digest.run(30, True, env)
        page.return_value["pagination"]["total"] = 0
        env["DIGEST_ORG"] = "another"
        with self.assertRaises(ValueError):
            digest.run(30, True, env)
        send.assert_not_called()

    @patch("digest.smtplib.SMTP_SSL")
    def test_reserve_once(self, smtp):
        with tempfile.TemporaryDirectory() as directory:
            env = dict(DIGEST_STATE=directory, DIGEST_FROM="from@example.com", DIGEST_TO="to@example.com",
                       SMTP_HOST="mail.example.com", SMTP_USER="mock", SMTP_PASSWORD="mock")
            end = datetime(2026, 8, 15, tzinfo=timezone.utc)
            digest.send("counts", env, end, 7)
            with self.assertRaises(FileExistsError):
                digest.send("counts", env, end, 7)
            smtp.return_value.__enter__.return_value.send_message.assert_called_once()


class TestBriefing(unittest.TestCase):
    @patch("digest.http.client.HTTPSConnection")
    def test_public_feed_uses_no_key_or_names(self, connection):
        response = connection.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = (
            b'{"data":[{"firstSeenAt":"2026-08-12T00:00:00Z","actorAttribution":{"canonicalName":"private"}},'
            b'{"firstSeenAt":"2025-08-12T00:00:00Z"}]}'
        )
        result = digest.public_brief(datetime(2026, 8, 15, tzinfo=timezone.utc), 7)
        connection.return_value.request.assert_called_once_with("GET", "/api/v1/feed?page=1")
        self.assertIn("1 first observed", result)
        self.assertIn("1 with actor attribution", result)
        self.assertNotIn("private", result)

    @patch("digest.collect", return_value=[])
    @patch("digest.public_brief", side_effect=OSError())
    @patch("builtins.print")
    def test_public_outage_preserves_digest(self, output, brief, collect):
        digest.run(7, False, {"DIGEST_ORG": "org", "DIGEST_API_KEY": "mock"}, True)
        self.assertIn("Public feed unavailable", output.call_args.args[0])
        self.assertIn("New matches", output.call_args.args[0])
