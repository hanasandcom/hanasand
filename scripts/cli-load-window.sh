#!/bin/sh
# Called over SSH by the release runner. No monitor configuration is changed.
set -eu
case "${1:-}" in start|end) ;; *) exit 2;; esac
case "${2:-}" in ''|*[!a-f0-9]*) exit 2;; esac
devices=$(nvidia-smi -i 0,1,2,3,4,5 --query-gpu=uuid --format=csv,noheader)
docker exec -i -e "DEVICES=$devices" -e "BATCH=$2" -e "PHASE=$1" hanasand_api bun - <<'JS'
import {renameSync,writeFileSync} from "node:fs"
const path = "/run/hanasand-cli-load.json"
const now = Date.now(), batch = process.env.BATCH
const devices = process.env.DEVICES.trim().split(/\s+/)
if (devices.length !== 6 || devices.some(id=>!/^GPU-[0-9a-f-]+$/i.test(id))) process.exit(1)
const marker = process.env.PHASE === "start" ? {batch,devices,start:now,end:now+60000} : await Bun.file(path).json()
if (marker.batch !== batch) process.exit(1)
if (process.env.PHASE === "end") marker.end = Math.min(marker.end,now)
writeFileSync(path+"."+batch,JSON.stringify(marker),{mode:0o600})
renameSync(path+"."+batch,path)
JS
