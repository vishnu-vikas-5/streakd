#!/bin/bash
# Installs the apk on a running emulator, takes the welcome tour by touch as
# a newcomer would, and checks that the task typed there ends up in the list.
set -euo pipefail
pkg=dev.streakd.todo
adb shell settings put global hide_error_dialogs 1 # the emulator's own apps sometimes freeze
adb install out/Streakd-android.apk
adb shell pm grant $pkg android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell monkey -p $pkg -c android.intent.category.LAUNCHER 1 > /dev/null
shot() { adb exec-out screencap -p > "out/android-$1.png"; }
# The page text is only readable this way, and the animation can make it retry.
sees() {
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1 || true
    [[ $(adb shell cat /sdcard/ui.xml 2> /dev/null || true) == *"$1"* ]] && return 0
    sleep 2
  done
  echo "Did not see: $1"; shot failed; return 1
}
size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${size%x*} h=${size#*x}
next() { adb shell input tap $((w * 84 / 100)) $((h * 94 / 100)); sleep 2; } # the button at the bottom right
enter() { adb shell input keyevent ENTER; sleep 2; }

sleep 12
sees "set up your desk"; shot 1-tour
next; next; shot 2-focus; next; next
sees "Add your first task"
adb shell input text 'ship%sit%s\$at\(23:59\)'; sleep 1; shot 3-task
enter; sees "Now finish one"
next; sees "You're ready"; shot 4-ready
next; sees "Open 1"; shot 5-list
booked=$(adb shell dumpsys alarm | grep -c "tag=.*$pkg" || true); echo "Alarms booked for the alert: $booked"
[ "$booked" -ge 1 ] || { echo 'The $at alert was not booked with Android'; exit 1; }

adb shell input tap $((w / 2)) $((h * 94 / 100)); sleep 2
enter; sleep 5; shot 6-timer
echo "Booked alarms:"; adb shell dumpsys alarm | grep -c "$pkg" || true
adb shell pidof $pkg
if adb logcat -d | grep -E "FATAL EXCEPTION|panicked at" | grep -i streakd; then exit 1; fi
