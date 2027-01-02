#!/bin/bash
# Installs the apk on a running emulator, adds a task, and checks it stays up.
set -euo pipefail
pkg=dev.streakd.todo
adb install out/Streakd-android.apk
adb logcat -c
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 15
adb exec-out screencap -p > out/android-1.png # the welcome tour
adb shell input keyevent BACK # skips it
sleep 3
size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${size%x*} h=${size#*x}
adb shell input tap $((w / 2)) $((h * 17 / 100))
sleep 2
adb shell input text 'ship%sit%stomorrow'
adb shell input keyevent ENTER
sleep 3
adb exec-out screencap -p > out/android-2.png
# The page text is only readable this way, and the animation can make it retry.
text=""
for _ in 1 2 3 4 5; do
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
  text=$(adb shell cat /sdcard/ui.xml 2>/dev/null || true)
  [[ $text == *"Open 1"* ]] && break
  sleep 2
done
# Hide the keyboard, open Focus, and press its focused Start button.
adb shell pm grant $pkg android.permission.POST_NOTIFICATIONS || true
adb shell input keyevent BACK; sleep 2
adb exec-out screencap -p > out/android-3.png
adb shell input tap $((w / 2)) $((h * 94 / 100)); sleep 2
adb shell input keyevent ENTER; sleep 7
adb exec-out screencap -p > out/android-4.png
echo "Booked alarms:"; adb shell dumpsys alarm | grep -c "$pkg" || true
adb shell pidof $pkg
if adb logcat -d | grep -E "FATAL EXCEPTION|panicked at"; then exit 1; fi
[[ $text == *"Open 1"* ]] || { echo "The task was not added, or the screen could not be read"; exit 1; }
