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
        darwin-arm64) expected=a6f8fabd8257c59563e785c37906ecae6d7a8c87051a6b899492c7888cb9b38b ;;
        darwin-amd64) expected=7d0eaa053e7433f66b004d8ea02efc647a2931ed0cf3e78db593a7e04bbc668e ;;
        linux-arm64) expected=0398604caaf0e292c5c65a1e3890878a44d5717ab51c8ba1048f93090ee1af5d ;;
        linux-amd64) expected=41a6a41a7342c7ed98389da19c324b14a12ee16d125bc0376e6c4edc4e020d00 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.9/hanasand-$os-$arch"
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
    if [ ! -e "$dir/chat" ] && [ ! -L "$dir/chat" ]; then
        ln -s hanasand "$dir/chat"
    elif [ ! "$dir/chat" -ef "$dir/hanasand" ]; then
        echo "Existing $dir/chat preserved. Use hanasand to start." >&2
    fi
    echo "Installed Hanasand CLI 0.1.9 in $dir"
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
            /dev/tty?*) exec "$dir/hanasand" setup <"$device" ;;
        esac
    elif ( : </dev/tty ) 2>/dev/null; then
        exec "$dir/hanasand" setup </dev/tty
    fi
    echo "Run \"$dir/hanasand\" setup in a terminal to sign in."
}

install_hanasand
