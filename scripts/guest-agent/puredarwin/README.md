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

Verify noninteractive stdin, stdout, stderr and exit codes, interactive terminal resizing, restart and refusal of an unrelated certificate. Verify a binary round trip with `lxc file push` and `lxc file pull`. SFTP uses the same certificate-pinned vsock connection as exec. The state and metrics endpoints read Mach CPU ticks, VM pages, process counts, root filesystem capacity and interface counters. Available memory includes inactive pages. Interface counters are 32-bit and can wrap. Disk I/O and swap counters are not collected.

## First boot

Build `xcrun clang -arch x86_64 -mmacosx-version-min=13.0 -O2 native/snapshot.c -o /tmp/pd-snapshot` on macOS. Install the helper as `pd-snapshot` and the Go agent as `pd-metrics-agent` in /usr/local/lib/hanasand on the LXD host, root-owned and mode 0755. Provisioning verifies both files against the guest disk before boot.

Build `integration/cert.go` in an isolated directory in the LXD 5.21.11 checkout with `GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -tags lxdhost -o pd-lxd-cert .`. Install that executable and `provision.sh` as root under /usr/local/lib/hanasand. Place the approved image fingerprint in the root-owned file `puredarwin-image` there. Install the service and timer in /etc/systemd/system and enable the timer.

The website marks a new guest pending after LXD has finished copying its disk. The host provisions credentials only for the matching never-booted image in the data pool. The website waits for ready before starting it. Enable guest metrics with `security.agent.metrics=true`. Website commands use UID 501 and GID 20. Host administrators can use `lxc exec NAME -- /bin/sh`.

Install `desktop-password.py` beside `provision.sh` on Inspur. First boot marks the approved Argon image pending. Once the LXD agent is online, the helper applies the stored credential through pdaccountsd to the image's uninitialized user account and verifies it. It skips accounts with existing credentials. The console key button uses the audited VM password endpoint.

Install spotlight.py, configure-desktop.sh, dock-icons.py, com.hanasand.dns.plist and the icons directory alongside provision.sh. The first-boot job installs the Argon Dock artwork and a launchd check that repairs an unscoped link-local-only resolver using DHCP on en0. To regenerate the PNGs, run node icons.cjs after installing frontend dependencies. The glyph license is in icons/LICENSE.

## Argon VideoToolbox

Build from the pinned PureDarwin checkout above. Copy src/Frameworks/VideoToolbox into an Argon build guest, add the vulkan/ and vk_video/ header directories from libvulkan-dev 1.3.275.0 and run sh build-videotoolbox.sh there. The script checks the old ABI and loads the encoder identifier. Install the resulting VideoToolbox file and install-videotoolbox.py alongside configure-desktop.sh on the host. Only the original Argon library digest is eligible for replacement. The encoder identifier is a property key and does not add hardware encoding to a VM.

## Argon browser

On Inspur install chrome.py and the x86_64 CoreText from the same PureDarwin revision (SHA256 0a1c0e7fd0a1495dd6b88537199c9c954d149d1a7699c601d111793ab5fb41c7) beside provision.sh. Place the private, profile-free Google Chrome 159.0.8154.113 application archive there as chrome.tgz (root, 0600). Check the digest in chrome.py before upgrading. The archive contains Google Chrome.app at the root. Keep binaries out of Git.

Provisioning stages the archive on the unbooted disk. First boot verifies and unpacks it, updates the two compatible frameworks, installs the Chrome launcher and verifies both web protocols. Check user.hanasand.browser for ready. Browser setup retries independently of password initialization.

Build the translucent Dock using sh build-dock.sh in the Argon guest with the headers listed in that script. Install the resulting Dock executable alongside dock-icons.py on the host. The installer verifies the stock revision before replacing it.

### Chrome console lifetime on Inspur

Install console-watch.py and chrome-session.py alongside configure-desktop.sh
in /usr/local/lib/hanasand, and enable hanasand-pd-console.service. The host
service reads established SPICE sockets across workers. It uses the local LXD
Unix socket and only acts on Argon instances with user.hanasand.chrome-session
set to enabled. New desktop configuration sets this after installing Chrome.

The watcher allows 12 seconds for reconnects. It signals only the default
desktop browser as UID 501. A marker requests tab restoration on the next
connection. Custom profiles are excluded. Browser session restore may lose
unsaved edits. GPU release additionally requires the idle-aware Venus runtime.

For Chrome provisioning, install chrome-launch.py beside chrome.py and
configure-desktop.sh. Install the compiled venus/test-metal-device.c as
hanasand-venus-check there for Venus guests. Keep these files root-owned.
The launcher verifies all three tested libraries and requires the V100 probe
to return zero. With that tested path it enables GPU rasterization and Metal
compositing. Missing drivers, failed presentation and probe timeouts select
software rendering. A new driver release requires revalidating the guest and
updating the hashes. This launcher does not attach GPUs or replace QEMU.
