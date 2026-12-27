#!/bin/sh
set -e

game_art_root=/mnt/game-art/public
for asset_set in buildings characters enemy-structures villages; do
  if [ ! -d "$game_art_root/$asset_set" ]; then
    echo "Required game asset mount is missing: $game_art_root/$asset_set" >&2
    exit 1
  fi
done

# Start Varnish in parallel with unpacking only the application files.
varnishd -a :3000 -f /etc/varnish/default.vcl -s malloc,256m -p thread_pool_min=50 -p thread_pool_max=4000 &
if [ ! -f /app/.bundle-ready ]; then
  tar -xzf /bundle.tar.gz -C /app
  touch /app/.bundle-ready
fi

for public_root in /app/public /app/frontend/public; do
  mkdir -p "$public_root"
  for asset_set in buildings characters enemy-structures villages; do
    rm -rf "$public_root/$asset_set"
    ln -s "$game_art_root/$asset_set" "$public_root/$asset_set"
  done
done

# Starts frontend
cd /app/frontend
HOSTNAME=0.0.0.0 PORT="${PORT:-3001}" exec bun server.js
