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
        darwin-arm64) expected=aecd83c9928892e19b3ca4e4b13b1820cafc015056b35e43c98a996519502f16 ;;
        darwin-amd64) expected=1e26c775ad1c24f6f87bf91a33698d7ab73bf6f0cd9310e19aa9bb636a8331a3 ;;
        linux-arm64) expected=119e4d48def324c383efde91174847d07d3ed450766308495a494cbb268e27a6 ;;
        linux-amd64) expected=10f7c17de7c9bc1e03703c79cf97828489af2395502c0981f6e3746afbbc7aea ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.1/hanasand-$os-$arch"
    dir="$HOME/.local/bin"
    mkdir -p "$dir"
    tmp=$(mktemp "$dir/.hanasand.XXXXXXXX")
    trap 'rm -f "$tmp"' EXIT
    if command -v curl >/dev/null; then
        curl -fsSL --proto '=https' -o "$tmp" "$url"
    elif command -v wget >/dev/null; then
        wget --https-only -O "$tmp" "$url"
    elif command -v nix-prefetch-url >/dev/null; then
        # Nix can fetch the pinned binary without installing curl or wget.
        result=$(nix-prefetch-url --print-path "$url" "$expected")
        cp "$(printf '%s\n' "$result" | tail -n 1)" "$tmp"
    else
        echo 'Download requires curl, wget or nix-prefetch-url.' >&2
        exit 1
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
    echo "Installed Hanasand CLI 0.1.1 in $dir"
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
