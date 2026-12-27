# PureDarwin LXD exec

The x86_64 driver and agent target PureDarwin Argon 25.5.0 on Inspur with LXD 5.21.11.

## Build

Use a clean PureDarwin checkout at 88ed6a6069b28f8f06aabf3e61f2d757389d65d1 on Linux with Nix flakes. From this directory set `export AGENT_SRC=$PWD`. In the PureDarwin checkout run

```sh
git submodule update --init --depth 1 external/corecrypto
python3 "$AGENT_SRC/integrate.py"
nix build path:.#pd.x86_64.iovirtiovsock-kext
```

In the agent directory run

```sh
clang++ -std=c++14 -Wall -Werror wire_test.cpp -o /tmp/pd-wire-test
/tmp/pd-wire-test
GOOS=darwin GOARCH=amd64 CGO_ENABLED=0 go build -o /tmp/pd-vsock-agent .
```

To exercise the HTTP and WebSocket handlers with Canonical's client, use a disposable LXD 5.21.11 source checkout. Copy `exec.go` and `integration/client_test.go` into a new `pdtest` directory there. Run `go mod edit -require github.com/creack/pty@v1.1.24` and `go test -mod=mod -tags lxdtest -timeout 20s ./pdtest`. The test uses an ephemeral TLS client identity and runs a local shell command as the current user.

## Image integration

The driver registers a standard stream transport with XNU. The second PCI personality handles the named com.canonical.lxd status port. The launch daemon binds AF_VSOCK port 8443 and accepts only host CID 2 with the pinned LXD client certificate.

For existing trusted release images, `assemble.py` uses the original EFI kernel collection's prelink order. Supply the kc-builder executable, a directory containing original.kc, kernel and Extensions from the same release, the XNU System.kext PlugIns directory, a new output path and `--driver /path/to/IOVirtIOVSock.kext`. For Inspur’s December 26 release, use the following wrapper. Its standalone kernel differs from the booted kernel. The wrapper reconstructs the matching kernel, fills in the KPI versions and verifies a byte-identical baseline before adding the drivers.

```sh
python3 release.py kcout/kc-builder base src/src/Kernel/xnu/config/System.kext/PlugIns IOVirtIOVSock.kext new.kc
```

Build kc-tools revision 05e5ed6a42533cfc4330559484e74b6dedeae51e with CMake. Install the collection at EFI/BOOT/kernel on a stopped disposable copy. Keep a recovery image and test both early probes and a cold boot.

The guest needs /usr/local/bin/pd-vsock-agent and the launchd plist in /System/Library/LaunchDaemons. Provision /etc/hanasand-lxd with mode 0700 owned by root. Use only this instance's agent.crt, agent.key and agent-client.crt (as server.crt), owned by root with mode 0400. Never distribute credentials in an image. Never copy the host's agent-client.key into the guest.

Verify noninteractive stdin, stdout, stderr and exit codes, interactive terminal resizing, restart and refusal of an unrelated certificate. This agent implements exec only. It does not implement the Linux agent's file transfer or state endpoints.

## First boot

Build `integration/cert.go` in an isolated directory in the LXD 5.21.11 checkout with `GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -tags lxdhost -o pd-lxd-cert .`. Install that executable and `provision.sh` as root under /usr/local/lib/hanasand. Place the approved image fingerprint in the root-owned file `puredarwin-image` there. Install the service and timer in /etc/systemd/system and enable the timer.

The website marks a new guest pending after LXD has finished copying its disk. The host provisions credentials only for the matching never-booted image in the data pool. The website waits for ready before starting it. Host metrics stay enabled through LXD’s fallback with security.agent.metrics=false. Website commands use UID 501 and GID 20. Host administrators can use `lxc exec NAME -- /bin/sh`.
