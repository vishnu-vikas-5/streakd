#!/bin/bash
# Adds the widget to the built app, signs everything ad hoc and makes the dmg.
# Usage: scripts/package-mac.sh path/to/Streakd.app output.dmg
set -euo pipefail
app=$1 dmg=$2
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$app/Contents/PlugIns" "$app/Contents/Frameworks" "$(dirname "$dmg")"
rm -rf "$app/Contents/PlugIns/StreakdWidget.appex"
cp -R "$root/widget/build/StreakdWidget.appex" "$app/Contents/PlugIns/"
cp "$root/widget/build/libStreakdBridge.dylib" "$app/Contents/Frameworks/"
codesign --force --sign - "$app/Contents/Frameworks/libStreakdBridge.dylib"
codesign --force --sign - --entitlements "$root/widget/Widget.entitlements" "$app/Contents/PlugIns/StreakdWidget.appex"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
stage=$(mktemp -d)
cp -R "$app" "$stage/" && ln -s /Applications "$stage/Applications"
hdiutil create -quiet -volname Streakd -srcfolder "$stage" -ov -format UDZO "$dmg"
rm -rf "$stage"
