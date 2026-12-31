#!/bin/bash
# Builds build/koban-unsigned.apk with the Android tools in Ubuntu's own archive:
#   apt-get install aapt dalvik-exchange zipalign apksigner libandroid-23-java libandroid-json-org-java libjson-java
# Then signs it when KOBAN_KEYSTORE and KOBAN_STORE_PASS are set. The key never belongs in this repo.
set -euo pipefail
cd "$(dirname "$0")"
unset JAVA_TOOL_OPTIONS
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
rm -rf ./build && mkdir -p build/gen build/classes
mkdir -p build/stubs && javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d build/stubs $(find stubs -name '*.java')
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I "$JAR"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$JAR" -cp build/stubs -d build/classes build/gen/com/hikari9/koban/R.java src/com/hikari9/koban/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$JAR" -0 arsc -0 ttf -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 build/raw.apk build/koban-unsigned.apk
if [ -n "${KOBAN_KEYSTORE:-}" ]; then
  apksigner sign --ks "$KOBAN_KEYSTORE" --ks-pass env:KOBAN_STORE_PASS --out build/koban.apk build/koban-unsigned.apk
  apksigner verify --min-sdk-version 26 build/koban.apk && ls -l build/koban.apk
fi
