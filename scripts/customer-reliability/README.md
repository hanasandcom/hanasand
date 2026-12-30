# Public customer journey monitor

Run from the repository root with Node 18.19 or newer. The default test command uses only offline fixtures. The second command explicitly opts into anonymous public GET requests. No accounts, notifications or external writes are used.

```sh
node --test scripts/customer-reliability/reporter.test.mjs frontend/tests/customer-journeys.test.mjs
HANASAND_PUBLIC_SMOKE=1 node --test --test-reporter=./scripts/customer-reliability/reporter.mjs frontend/tests/customer-journeys.test.mjs
```

Each run prints one JSON report. Review failed journeys, HTTP status codes, paths, suggested actions and elapsed milliseconds. A failed or skipped journey makes the monitored run unsuccessful. A passing run covers the public routes and identity redirects only. It cannot verify signed-in behavior.

## Optional user timer on Inspur

Use the deployment account with an active user manager and the checkout at ~/hanasand. Check for existing units before installation. Keep overrides intact and review any existing configuration before updating. No sudo is needed.

```sh
cd ~/hanasand
/usr/bin/node --version
systemctl --user cat hanasand-customer-reliability.{service,timer}
systemd-analyze --user verify scripts/customer-reliability/hanasand-customer-reliability.{service,timer}
install -d ~/.config/systemd/user
install -m 0644 scripts/customer-reliability/hanasand-customer-reliability.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start hanasand-customer-reliability.service
journalctl --user -u hanasand-customer-reliability.service -o cat -n 5
```

After reviewing the first run, enable periodic checks. The timer runs roughly ten minutes after the previous run ends. The journal retains individual reports according to host policy. A missing user manager or a stopped timer means no checks run. Check lingering if checks must continue after logout.

```sh
systemctl --user enable --now hanasand-customer-reliability.timer
systemctl --user list-timers hanasand-customer-reliability.timer
loginctl show-user "$USER" -p Linger
```

Stop future runs with `systemctl --user disable --now hanasand-customer-reliability.timer`. The running check, if any, will finish.

## Hosts without a user systemd bus

Use one scheduler only. With GNU timeout, flock and Node installed, run
`/bin/sh "$HOME/hanasand/scripts/customer-reliability/run.sh"` as the deployment user.
Inspect `~/.local/state/hanasand-journeys/latest.json` before scheduling. The script
keeps 144 reports in history.jsonl, skips overlapping runs and logs a generic
failure via syslog. To use cron, add this single user crontab entry. Remove only
this entry to stop the monitor.

```cron
*/10 * * * * /bin/sh "$HOME/hanasand/scripts/customer-reliability/run.sh" # hanasand-customer-reliability
```
