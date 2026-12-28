#!/bin/sh
# Generated with scripts/package.sh before publication.
set -eu

install_hanasand() {
    case "$(uname -s)" in
        Darwin) os=darwin ;;
        Linux) os=linux ;;
        *) echo 'Hanasand CLI requires macOS, Linux or Windows (PowerShell).' >&2; exit 1 ;;
    esac
    case "$(uname -m)" in
        arm64|aarch64) arch=arm64 ;;
        amd64|x86_64) arch=amd64 ;;
        *) echo 'Hanasand CLI requires ARM64 or x86-64.' >&2; exit 1 ;;
    esac
    case "$os-$arch" in
        darwin-arm64) expected=19a7814b1f56fb62b4784f72031151995496a536944e7031adf5f0c7d9082534 ;;
        darwin-amd64) expected=fa9d71b971c0a2e7e608ac145f6fcab03da38534b8c0724508318afe8abe2bbc ;;
        linux-arm64) expected=551399b3de9288973661c47e898b5ea2780e44188e08fdebdd71f4df83ef1b46 ;;
        linux-amd64) expected=623bfe670735d76fcfddac4033a2dc4178c670c1e12519bcfc2f502a0b6ed179 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.0/hanasand-$os-$arch"
    dir="$HOME/.local/bin"
    mkdir -p "$dir"
    tmp=$(mktemp "$dir/.hanasand.XXXXXXXX")
    trap 'rm -f "$tmp"' EXIT
    if command -v curl >/dev/null; then
        curl -fsSL --proto '=https' -o "$tmp" "$url"
    else
        wget --https-only -O "$tmp" "$url"
    fi
    if command -v sha256sum >/dev/null; then
        digest=$(sha256sum < "$tmp")
    else
        digest=$(shasum -a 256 < "$tmp")
    fi
    if [ "${digest%% *}" != "$expected" ]; then
        echo 'Hanasand CLI checksum failed. Installation stopped.' >&2
        exit 1
    fi
    chmod 755 "$tmp"
    mv -f "$tmp" "$dir/hanasand"
    trap - EXIT
    echo "Installed Hanasand CLI 0.1.0 in $dir"
    case ":$PATH:" in
        *":$dir:"*) ;;
        *)
            echo 'To use hanasand in future sessions, add $HOME/.local/bin to your PATH.'
            export PATH="$dir:$PATH"
            ;;
    esac
    if ( : </dev/tty ) 2>/dev/null; then
        exec "$dir/hanasand" setup </dev/tty
    fi
    echo "Run \"$dir/hanasand\" setup in a terminal to sign in."
}

install_hanasand
