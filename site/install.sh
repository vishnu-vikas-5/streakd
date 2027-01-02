#!/bin/sh
# Installs or updates Streakd on a Mac:
#   curl -fsSL https://streakd-wheat.vercel.app/install.sh | sh
# It downloads the latest release from GitHub, checks it is intact, and puts
# Streakd in Applications. Your tasks are kept. Nothing else is changed.
# Set STREAKD_DIR to install somewhere else.
set -eu

main() {
  from="https://github.com/vishnu-vikas-5/streakd/releases/latest/download"
  file="Streakd-mac-update.tar.gz"
  fail() { echo "Streakd was not installed: $1" >&2; exit 1; }

  # A stalled connection is dropped and tried again, never waited on forever.
  get() {
    curl -fL --show-error "$2" --connect-timeout 10 --speed-limit 500 --speed-time 15 \
      --retry 4 --retry-delay 1 --retry-all-errors "$from/$1" -o "$tmp/$1" ||
      fail "the download didn't work. Are you online?"
  }

  [ "$(uname)" = Darwin ] || fail "this command is for Macs. See https://streakd-wheat.vercel.app"
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || fail "it needs macOS 14 or newer"

  dir="${STREAKD_DIR:-/Applications}"
  [ -w "$dir" ] || dir="$HOME/Applications"
  mkdir -p "$dir"
  app="$dir/Streakd.app"

  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT

  echo "Downloading Streakd..."
  get "SHA256SUMS.txt" --silent
  get "$file" --progress-bar

  want=$(awk -v f="$file" '$2 == f { print $1 }' "$tmp/SHA256SUMS.txt")
  got=$(shasum -a 256 "$tmp/$file" | cut -d' ' -f1)
  [ -n "$want" ] && [ "$want" = "$got" ] || fail "the download is damaged. Please try again"

  tar -xzf "$tmp/$file" -C "$tmp"
  codesign --verify --deep --strict "$tmp/Streakd.app" || fail "the app is damaged. Please try again"

  # Streakd saves every change as you make it, so closing it here loses nothing.
  pkill -f "$app/Contents/MacOS/streakd" 2> /dev/null && sleep 1 || true
  if [ -e "$app" ]; then mv "$app" "$tmp/old.app"; fi
  if ! mv "$tmp/Streakd.app" "$app"; then
    if [ -e "$tmp/old.app" ]; then mv "$tmp/old.app" "$app"; fi
    fail "could not write to $dir"
  fi

  echo "Streakd $(defaults read "$app/Contents/Info" CFBundleShortVersionString) is in $dir."
  [ -n "${STREAKD_NO_OPEN:-}" ] || open "$app"
}

# Everything is inside main, so a download cut off halfway runs nothing.
main
