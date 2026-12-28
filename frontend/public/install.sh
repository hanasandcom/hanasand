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
        darwin-arm64) expected=7479265c68d71ec3cfea07f4becb148c3ddd3eac7d9596f6bd1e3d13850d649f ;;
        darwin-amd64) expected=7d0db8787b1d5b77b7900408ec7efdbed72ae05f2b0b3de8eb3f68c6c0f32f06 ;;
        linux-arm64) expected=3ffea2e69d8a9dc5af5257bc9c35d510c08c3de90a2c45d3e51494946be11d95 ;;
        linux-amd64) expected=3eb58116acb50870b9368f97ca79847bc6d9c852f0dc08dffd56f9d393ae7144 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.83/hanasand-$os-$arch"
    dir="$HOME/.local/bin"
    set -- setup
    if [ -x "$dir/hanasand" ] || [ -e /etc/NIXOS ]; then set --; fi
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
                if grep -Fqx "$setting" "$profile" 2>/dev/null ||
                    printf '\n# Hanasand CLI\n%s\n' "$setting" >> "$profile"; then
                    echo 'Open a new terminal or run this in your shell:'
                fi
            fi
            case "${SHELL:-}" in
                */fish) echo 'fish_add_path "$HOME/.local/bin"' ;;
                *) echo "$setting" ;;
            esac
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
    echo "Installed Hanasand CLI 0.1.83. Run $dir/hanasand $* in a terminal."
}

install_hanasand
