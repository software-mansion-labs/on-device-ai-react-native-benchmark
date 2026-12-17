#!/bin/bash
# Re-measurement of buildTimeClean / appSizeDelta for react-native-executorch 1.0.0 (2026-12-10).
# Three result sets (bench/data/developer-level/_snapshot/buildprobe-<set>/):
#   rne-1.0.0             what an app without a `react-native-executorch` block in package.json gets: every backend
#                         except QNN (xnnpack, coreml, mlx, vulkan; opencv, phonemis). base x2 and the library x2 per
#                         platform, alternating. This is the developer-level value.
#   rne-1.0.0-qnn         Android, QNN opted in, default APK packaging (native libraries stored uncompressed).
#   rne-1.0.0-qnn-legacy  Android, QNN opted in, -Pexpo.useLegacyPackaging=true (what QNN needs to load on a phone);
#                         with a base build of the same packaging.
# The working tree normally has QNN opted in and an MLX backend patched for measurements on the iPhone
# (software-mansion-labs/executorch PR #33). For the probes the released libMLXBackend.a and `enableQnn: false` are put
# in place and restored on exit. Do not build the measurement app while this runs.
set -u
REPO=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
RNE=$REPO/node_modules/react-native-executorch
MLX=$RNE/third-party/ios/MLXBackend.xcframework/ios-arm64/libMLXBackend.a
CFG=$RNE/rne-build-config.json
ORIG=${BENCH_SESSION_KIT:-$REPO/reports/phone-session-kit}/ios/libMLXBackend.a.orig-rne-1.0.0  # the released library, saved before patching
BP="python3 -I $REPO/bench/tools/devlevel/buildprobe/buildprobe.py"
BK=$(mktemp -d /tmp/rne100-probe-backup.XXXXXX)
cp -p "$MLX" "$BK/libMLXBackend.a" && cp -p "$CFG" "$BK/rne-build-config.json" || exit 1
restore() {
  cp -p "$BK/libMLXBackend.a" "$MLX"; cp -p "$BK/rne-build-config.json" "$CFG"
  echo "##### restored: $(shasum -a 256 "$MLX" | cut -c1-16) $(tr -d ' \n' < "$CFG")"
}
trap restore EXIT
qnn() { node -e 'const fs=require("fs");const c=JSON.parse(fs.readFileSync(process.argv[1]));c.enableQnn=process.argv[2]==="on";fs.writeFileSync(process.argv[1],JSON.stringify(c,null,2))' "$CFG" "$1"; }
export PATH=$HOME/.nvm/versions/node/v22.23.2/bin:$PATH

cp -p "$ORIG" "$MLX"; qnn off
for plat in ${PLATFORMS:-ios android}; do
  for rep in 1 2; do
    $BP --set rne-1.0.0 run base $plat --rep $rep
    $BP --set rne-1.0.0 run react-native-executorch $plat --rep $rep
  done
done
if [[ " ${PLATFORMS:-ios android} " == *" android "* ]]; then
  qnn on
  $BP --set rne-1.0.0-qnn run react-native-executorch android
  $BP --set rne-1.0.0-qnn-legacy --gradle-arg=-Pexpo.useLegacyPackaging=true run base android
  $BP --set rne-1.0.0-qnn-legacy --gradle-arg=-Pexpo.useLegacyPackaging=true run react-native-executorch android
  $BP restore-nm
fi
$BP --set rne-1.0.0 summarize
$BP --set rne-1.0.0-qnn-legacy summarize
echo "##### CHAIN DONE"
