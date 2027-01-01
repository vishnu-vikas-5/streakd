#!/bin/bash
# Installs the apk on a running emulator, adds a task, and checks it stays up.
set -euo pipefail
pkg=dev.streakd.todo
adb install out/Streakd-android.apk
adb logcat -c
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 15
adb exec-out screencap -p > out/android-1.png
size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${size%x*} h=${size#*x}
adb shell input tap $((w / 2)) $((h * 17 / 100))
sleep 2
adb shell input text 'ship%sit%stomorrow'
adb shell input keyevent ENTER
sleep 3
adb exec-out screencap -p > out/android-2.png
adb shell pidof $pkg
if adb logcat -d | grep -E "FATAL EXCEPTION|panicked at"; then exit 1; fi
