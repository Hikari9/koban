#!/bin/bash
# Desktop tests: money maths, sign-in, sync and widget state, plus PNGs of every widget size in build/shots.
# Needs the build.sh packages and: apt-get install libasm-java
set -euo pipefail
cd "$(dirname "$0")"
unset JAVA_TOOL_OPTIONS
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; J=/usr/share/java
[ -d build/gen ] || ./build.sh
rm -rf ./build/t && mkdir -p build/t/tool build/t/c build/shots
javac -d build/t/tool -cp $J/asm.jar test/Defaults.java
java -cp build/t/tool:$J/asm.jar Defaults "$JAR" build/t/android.jar
CP=build/t/c:${JSON_JAR:-$J/json-android.jar}:build/t/android.jar
javac -nowarn -Xlint:-options -d build/t/c -cp "$CP" $(find test/fakes stubs -name '*.java') build/gen/com/hikari9/koban/R.java src/com/hikari9/koban/*.java test/AwtPen.java test/Shots.java test/Parity.java test/Flow.java test/Instant.java test/Updates.java
java -Xverify:none -cp "$CP" com.hikari9.koban.Flow 2>&1 | grep -v 'warning'
java -Djava.awt.headless=true -Xverify:none -cp "$CP" com.hikari9.koban.Shots assets build/shots
