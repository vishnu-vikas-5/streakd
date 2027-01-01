#!/bin/bash
# Builds the widget and its reload bridge for both Mac architectures.
# Needs only Apple's command line tools, not full Xcode.
set -euo pipefail
cd "$(dirname "$0")/../widget"
rm -rf build && mkdir -p build/StreakdWidget.appex/Contents/MacOS
pids=()
for arch in arm64 x86_64; do
  common=(-O -swift-version 5 -target "$arch-apple-macos14.0" -module-cache-path "build/cache-$arch")
  xcrun swiftc "${common[@]}" -parse-as-library -application-extension -module-name StreakdWidget \
    -Xlinker -e -Xlinker _NSExtensionMain Widget.swift -o "build/widget-$arch" & pids+=($!)
  xcrun swiftc "${common[@]}" -emit-library -module-name StreakdBridge Bridge.swift -o "build/bridge-$arch" & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
lipo -create build/widget-{arm64,x86_64} -output build/StreakdWidget.appex/Contents/MacOS/StreakdWidget
lipo -create build/bridge-{arm64,x86_64} -output build/libStreakdBridge.dylib
install_name_tool -id @rpath/libStreakdBridge.dylib build/libStreakdBridge.dylib
cp Info.plist build/StreakdWidget.appex/Contents/Info.plist
