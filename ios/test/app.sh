#!/bin/bash
# The app's own code on a desktop. Ubuntu: apt install clang libgnustep-base-dev gobjc libblocksruntime-dev
set -euo pipefail
cd "$(dirname "$0")"
o=$(mktemp -d); python3 -I fakes.py "$o"
mkdir "$o/objc"; echo "#include <Block.h>" > "$o/objc/blocks_runtime.h" # what this GNUstep expects to find
export HOME=$o
clang -DKOBAN_TEST -I"$o" -I../src $(gnustep-config --objc-flags 2>/dev/null) -fobjc-runtime=gcc -fblocks -g -O0 -Wno-everything \
  -I$(ls -d /usr/lib/gcc/x86_64-linux-gnu/*/include | tail -1) "$o/app.m" "$o/Auth.m" "$o/fake.m" -o "$o/app" -L$(ls -d /usr/lib/gcc/x86_64-linux-gnu/*/ | tail -1) -Wl,--no-as-needed -lBlocksRuntime \
  $(gnustep-config --base-libs 2>/dev/null) -l:libcrypto.so.3
${DEBUG:-} "$o/app"
