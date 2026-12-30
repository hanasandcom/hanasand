"""Deployment client for Python 3.10+. Uses only the standard library."""
import argparse
import http.client
import json
import os
import re
from pathlib import Path


class Delivery:
    def __init__(self, token=None):
        self._token = token or os.environ["HANASAND_DEPLOY_TOKEN"]
        if not re.fullmatch(r"hdeploy_[0-9a-f]{64}", self._token):
            raise ValueError("Invalid deployment token format")

    def _request(self, method, body=None):
        conn = http.client.HTTPSConnection("hanasand.com", timeout=900)
        try:
            conn.request(method, "/api/backend/ai/delivery", json.dumps(body) if body else None,
                         {"Authorization": "Bearer " + self._token, "Content-Type": "application/json"})
            response = conn.getresponse()
            if not 200 <= response.status < 300:
                raise RuntimeError(f"Delivery returned HTTP {response.status}. Check deployment history before retrying.")
            return json.load(response)
        finally:
            conn.close()

    def status(self):
        return self._request("GET")

    def configure(self, port, health_path):
        return self._request("PUT", {"port": port, "healthPath": health_path})

    def deploy(self, revision):
        if not re.fullmatch(r"[a-f0-9]{40}", revision):
            raise ValueError("Expected a full Git commit ID")
        return self._request("POST", {"revision": revision})

    def clear(self):
        return self._request("DELETE")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["status", "configure", "deploy", "clear"])
    parser.add_argument("--config", default="hanasand.json")
    parser.add_argument("--revision")
    args = parser.parse_args()
    client = Delivery()
    if args.command == "configure":
        settings = json.loads(Path(args.config).read_text())
        print(client.configure(settings["port"], settings["healthPath"]))
    elif args.command == "deploy":
        print(client.deploy(args.revision or ""))
    else:
        print(client.status() if args.command == "status" else client.clear())
