# PureDarwin LXD exec

This is an experimental x86_64 guest driver and agent. Keep it off production images until a disposable guest passes the boot, authentication and exec checks.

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

For existing trusted release images, `assemble.py` uses the original EFI kernel collection's prelink order. Supply the kc-builder executable, a directory containing original.kc, kernel and Extensions from the same release, the XNU System.kext PlugIns directory, a new output path and `--driver /path/to/IOVirtIOVSock.kext`. Rebuild only on a copy with a recovery path.

The guest needs /usr/local/bin/pd-vsock-agent and the launchd plist in /System/Library/LaunchDaemons. Provision /etc/hanasand-lxd with mode 0700 owned by root. Use only this instance's agent.crt, agent.key and agent-client.crt (as server.crt), owned by root with mode 0400. Never distribute credentials in an image. Never copy the host's agent-client.key into the guest.

Verify noninteractive stdin, stdout, stderr and exit codes, interactive terminal resizing, restart and refusal of an unrelated certificate. This agent implements exec only. It does not implement the Linux agent's file transfer or state endpoints.
