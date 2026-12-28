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
        darwin-arm64) expected=61c4ef36aaee634598df5458926bb96c7e682000e076c93fe42aeb437b255d07 ;;
        darwin-amd64) expected=eba95f12a5f0bdf0699d386128e8ffbf4f5ca3ad2425c3d2cf0c052f56d27fe2 ;;
        linux-arm64) expected=dabc035e36cd771a10409e7231e3482709b470e81df4f14bd251224cd65706f2 ;;
        linux-amd64) expected=bd549a5d3df76018592ed74a0cdbe57e29a34c0c6da9e2c25347fb93e9972447 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.24/hanasand-$os-$arch"
    dir="$HOME/.local/bin"
    set -- setup
    if [ -x "$dir/hanasand" ]; then set --; fi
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
    if [ ! -e "$dir/chat" ] && [ ! -L "$dir/chat" ]; then
        ln -s hanasand "$dir/chat"
    elif [ ! "$dir/chat" -ef "$dir/hanasand" ]; then
        echo "Existing $dir/chat preserved. Use hanasand to start." >&2
    fi
    case ":$PATH:" in
        *":$dir:"*) ;;
        *)
            profile=
            case "${SHELL:-}" in
                */zsh) profile="${ZDOTDIR:-$HOME}/.zshrc" ;;
                */bash) profile="$HOME/.bashrc" ;;
            esac
            setting='export PATH="$HOME/.local/bin:$PATH"'
            if [ -n "$profile" ] && [ ! -L "$profile" ] && command -v grep >/dev/null; then
                if ! grep -Fqx "$setting" "$profile" 2>/dev/null; then
                    printf '\n# Hanasand CLI\n%s\n' "$setting" >> "$profile" || echo "$setting"
                fi
                echo "Open a new terminal to use hanasand or chat."
            else
                echo "To start later, run $dir/hanasand or add $dir to PATH."
            fi
            export PATH="$dir:$PATH"
            ;;
    esac
    # macOS kqueue cannot watch the /dev/tty proxy. Resolve the actual
    # terminal from stdout before command substitution redirects it.
    if [ "$os" = darwin ]; then
        { device=$(tty <&3 2>/dev/null) || device=; } 3>&1
        case "$device" in
            /dev/tty?*) exec "$dir/hanasand" "$@" <"$device" ;;
        esac
    elif ( : </dev/tty ) 2>/dev/null; then
        exec "$dir/hanasand" "$@" </dev/tty
    fi
    echo "Installed Hanasand CLI 0.1.24. Run $dir/hanasand $* in a terminal."
}

install_hanasand
