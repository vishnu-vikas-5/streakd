#!/bin/bash
# Adds the widget to the built app, signs everything ad hoc and makes the dmg.
# Usage: scripts/package-mac.sh path/to/Streakd.app output.dmg
set -euo pipefail
app=$1 dmg=$2
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$(dirname "$dmg")"
app_path="$(cd "$app" && pwd)" dmg_path="$(cd "$(dirname "$dmg")" && pwd)/$(basename "$dmg")"
mkdir -p "$app/Contents/PlugIns" "$app/Contents/Frameworks"
rm -rf "$app/Contents/PlugIns/StreakdWidget.appex"
cp -R "$root/widget/build/StreakdWidget.appex" "$app/Contents/PlugIns/"
cp "$root/widget/build/libStreakdBridge.dylib" "$app/Contents/Frameworks/"
codesign --force --sign - "$app/Contents/Frameworks/libStreakdBridge.dylib"
codesign --force --sign - --entitlements "$root/widget/Widget.entitlements" "$app/Contents/PlugIns/StreakdWidget.appex"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
# What the app downloads when it updates itself.
COPYFILE_DISABLE=1 tar -czf "$(dirname "$dmg")/Streakd-mac-update.tar.gz" -C "$(dirname "$app_path")" "$(basename "$app_path")"
rm -f "$dmg"
if command -v dmgbuild > /dev/null; then
  (cd "$root" && dmgbuild -s scripts/dmg-settings.py -D app="$app_path" Streakd "$dmg_path")
else # Still a working dmg, without the drawn window.
  echo "dmgbuild not found: making a plain dmg (pip install dmgbuild for the designed one)"
  stage=$(mktemp -d)
  cp -R "$app" "$stage/" && ln -s /Applications "$stage/Applications"
  hdiutil create -quiet -volname Streakd -srcfolder "$stage" -ov -format UDZO "$dmg"
  rm -rf "$stage"
fi
