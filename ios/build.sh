#!/bin/bash
# Makes build/Koban-<version>-unsigned.ipa, with the version of the Android app (android/AndroidManifest.xml).
# On Linux with Ubuntu's clang, lld, llvm and zip (no Mac, no Apple files);
# on a Mac with Xcode it uses Apple's own headers and linker instead.
set -euo pipefail
cd "$(dirname "$0")"
MIN=15.0
rm -rf build
app=build/Payload/Koban.app
mkdir -p "$app" build/o

if [ "$(uname)" = Darwin ]; then
  xcrun -sdk iphoneos clang -arch arm64 -miphoneos-version-min=$MIN -fobjc-arc -Os -Wall -Werror src/*.m -o "$app/Koban" \
    -framework UIKit -framework Foundation -framework WebKit -framework Security -framework AuthenticationServices -framework QuartzCore
else
  LLVM=${LLVM:-/usr/lib/llvm-18/bin}
  for f in src/*.m; do
    "$LLVM/clang" -target arm64-apple-ios$MIN -nostdlibinc -fobjc-arc -fblocks -Os -Wall -Werror -c "$f" -o "build/o/$(basename "$f" .m).o"
  done
  # Which of Apple's libraries to load. They are named here with nothing in them, so every name is looked up when the app starts.
  libs=()
  for n in UIKit Foundation CoreFoundation WebKit Security AuthenticationServices QuartzCore; do libs+=("/System/Library/Frameworks/$n.framework/$n"); done
  for n in /usr/lib/libobjc.A.dylib /usr/lib/libSystem.B.dylib "${libs[@]}"; do
    printf -- "--- !tapi-tbd\ntbd-version: 4\ntargets: [ arm64-ios ]\ninstall-name: '%s'\n...\n" "$n" > "build/o/$(basename "$n").tbd"
  done
  # 18.0 is the iOS whose behaviour the app asks for; -headerpad leaves room for the signature that is added later
  "$LLVM/ld64.lld" -arch arm64 -platform_version ios $MIN 18.0 -fixup_chains -undefined dynamic_lookup -headerpad 4000 -dead_strip -x \
    -o "$app/Koban" build/o/*.o build/o/*.tbd
fi

manifest=../android/AndroidManifest.xml
v=$(sed -n 's/.*android:versionName="\([0-9.]*\)".*/\1/p' $manifest); code=$(sed -n 's/.*android:versionCode="\([0-9]*\)".*/\1/p' $manifest)
[ -n "$v" ] && [ -n "$code" ] || { echo "no version in $manifest"; exit 1; }
sed "s/%VERSION%/$v/; s/%CODE%/$code/" Info.plist > "$app/Info.plist"
cp res/*.png "$app/"
cp ../android/assets/{body,bold,display}.ttf "$app/"
cp ../android/assets/FONTS-LICENSE.txt "$app/"
printf 'APPL????' > "$app/PkgInfo"
python3 -I - "$app/page.js" <<'P'
import sys
page = open('page.js').read()
assert page.count('/*PAGE*/') == 1 and page.count('%SITE%') == 1
open(sys.argv[1], 'w').write(page.replace('/*PAGE*/', open('../android/assets/page.js').read()).replace('%SITE%', 'https://koban-nu.vercel.app'))
P
(cd build && find Payload -exec touch -t 202601010000 {} + && zip -qrX "Koban-$v-unsigned.ipa" Payload)
ls -l "build/Koban-$v-unsigned.ipa"
