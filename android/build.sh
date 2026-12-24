#!/bin/bash
# Сборка APK без Android Studio (Ubuntu/Debian):
#   apt-get install aapt apksigner zipalign openjdk-21-jdk-headless
# Запуск: KEYSTORE=/путь/pay.p12 KEYPASS=пароль android/build.sh
# Ключ подписи в репозиторий НЕ класть: без него нельзя выпустить обновление, с ним любой выпустит своё.
# ANDROID_JAR — android.jar из SDK (API 34); если не задан, берётся android-all с Maven Central.
set -euo pipefail
cd "$(dirname "$0")"
: "${KEYSTORE:?путь к ключу}" "${KEYPASS:?пароль ключа}"
export KEYPASS
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
V=14-robolectric-10818077
if [ -z "${ANDROID_JAR:-}" ]; then
  ANDROID_JAR=~/.cache/android-all-$V.jar; mkdir -p ~/.cache
  [ -s "$ANDROID_JAR" ] || curl -sf --retry 3 -o "$ANDROID_JAR" "https://repo1.maven.org/maven2/org/robolectric/android-all/$V/android-all-$V.jar"
fi
R8=~/.cache/r8-8.7.18.jar
[ -s "$R8" ] || curl -sfL --retry 3 -o "$R8" https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.7.18/r8-8.7.18.jar
mkdir "$W/cls"
javac --release 8 -Xlint:-options -encoding UTF-8 -cp "$ANDROID_JAR" -d "$W/cls" src/uz/mybudget/pay/*.java
java -cp "$R8" com.android.tools.r8.D8 --release --min-api 26 --lib "$ANDROID_JAR" --output "$W" "$W"/cls/uz/mybudget/pay/*.class
aapt package -f -M AndroidManifest.xml -S res -I "$ANDROID_JAR" -0 arsc -F "$W/a.apk"
(cd "$W" && aapt add a.apk classes.dex >/dev/null)
zipalign -f -p 4 "$W/a.apk" "$W/b.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --min-sdk-version 26 --out ../budget-pay.apk "$W/b.apk"
rm -f ../budget-pay.apk.idsig
apksigner verify --min-sdk-version 26 --print-certs ../budget-pay.apk | head -2
ls -l ../budget-pay.apk
