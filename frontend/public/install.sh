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
        darwin-arm64) expected=3c7de15725069e1cae0488f2a1e30105be3fa37dc2a10a2719343b5e478bd981 ;;
        darwin-amd64) expected=32e85e96ea8aef9b695a67cfc068df350742e3cc651d2f6c964d9fe921989be1 ;;
        linux-arm64) expected=cd30e3b9684c7b959b89b63bbeab465165a8b0329643b4299aa8cc3c651592e3 ;;
        linux-amd64) expected=63b6fd452f1153d27ecfa653bc29285177237cd63fe833a20474803f283f5487 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.11/hanasand-$os-$arch"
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
    echo "Installed Hanasand CLI 0.1.11. Run $dir/hanasand $* in a terminal."
}

install_hanasand
