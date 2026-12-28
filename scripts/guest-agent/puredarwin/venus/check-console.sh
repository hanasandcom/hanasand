#!/bin/bash
# Run against a disposable VM on an otherwise stable GPU.
set -eu
gpu=${1:?GPU index}
baseline=${2:?Free MiB before starting the VM}
pid=${3:?QEMU PID}
socket=${4:?Private VNC socket}
[[ $baseline =~ ^[0-9]+$ && $pid =~ ^[1-9][0-9]*$ && -S $socket ]]
kill -0 "$pid"
status=0
python3 "$(dirname "$0")/scroll-test.py" "$socket" "$gpu" "$baseline" || status=1
sleep 5
kill -0 "$pid"
free=$(nvidia-smi -i "$gpu" --query-gpu=memory.free --format=csv,noheader,nounits)
[[ $free =~ ^[0-9]+$ ]]
echo "GPU free memory change after disconnect: $((free - baseline)) MiB"
if (( free < baseline )); then
    echo 'GPU memory below baseline. Inspect renderer processes and other workloads.' >&2
    status=1
fi
exit "$status"
