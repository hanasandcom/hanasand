#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
install -D -m644 read-argon.py /usr/local/lib/hanasand/read-argon.py
install -m644 hanasand-argon.service hanasand-argon.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hanasand-argon.timer
systemctl start hanasand-argon.service
