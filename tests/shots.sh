#!/bin/sh
# Checks the extension and screenshots every state into tests/shots/, from a headless GNOME Shell
# with fake tray apps. The whole D-Bus session gets its own config, data and runtime dirs: services
# it starts (dconf above all) inherit the bus's environment, not the Shell's.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM
mkdir -p "$tmp/config" "$tmp/data" "$tmp/cache" "$tmp/state" "$tmp/runtime"
chmod 700 "$tmp" "$tmp/runtime"
# Only a user database: the system one (Manjaro) turns on Dash to Dock and others.
echo "user-db:user" > "$tmp/profile"
real_enabled=$(gsettings get org.gnome.shell enabled-extensions)

glib-compile-schemas --strict "$root/extension/jig@breno5g/schemas"
mkdir -p "$root/tests/shots"
rm -f "$root/tests/shots"/*.png
# The real data dir stays readable (desktop files give apps their names and icons), never written.
env DCONF_PROFILE="$tmp/profile" XDG_CONFIG_HOME="$tmp/config" XDG_DATA_HOME="$tmp/data" \
    XDG_CACHE_HOME="$tmp/cache" XDG_STATE_HOME="$tmp/state" XDG_RUNTIME_DIR="$tmp/runtime" \
    XDG_DATA_DIRS="$HOME/.local/share:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}" \
    JIG_ROOT="$root" \
    timeout 180 dbus-run-session -- gnome-shell --headless --no-x11 --virtual-monitor 1100x1000 \
    --automation-script="$root/tests/shots.js" > "$root/tests/shots/shell.log" 2>&1 || true

grep -E 'SHOTS|JS ERROR|Jig:|jig@' "$root/tests/shots/shell.log" || true
if [ "$(gsettings get org.gnome.shell enabled-extensions)" != "$real_enabled" ]; then
    echo "The test changed the real session's enabled extensions! Was: $real_enabled" >&2
    exit 2
fi
if grep -q 'JS ERROR' "$root/tests/shots/shell.log"; then
    echo "JS errors in tests/shots/shell.log, even if every check passed" >&2
    exit 1
fi
grep -q 'SHOTS all checks passed' "$root/tests/shots/shell.log"
