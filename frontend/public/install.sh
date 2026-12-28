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
        darwin-arm64) expected=5b15c8e4140716987f035df5b4f0e1d43a0e7ffdbb0a7c1c10de746f4eb8fe85 ;;
        darwin-amd64) expected=ae4b37a2e7c44b487d2568782a61b2aa16f07a74306dc8f0a8acc8b28520b9ce ;;
        linux-arm64) expected=d733381a7f5959c5c583ab4927b958de8908dc65864e9ee7b4e28585af54c155 ;;
        linux-amd64) expected=3e5d8170261094415fe139ae1b8c1332a6093f26562697c1d98d82650bfbf064 ;;
    esac
    url="https://hanasand.com/cli-releases/0.1.53/hanasand-$os-$arch"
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
    echo "Installed Hanasand CLI 0.1.53. Run $dir/hanasand $* in a terminal."
}

install_hanasand
