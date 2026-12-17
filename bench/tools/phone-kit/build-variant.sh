#!/bin/zsh
# usage: build-variant.sh <variant> <tag> [ios-only|android-only]; always re-prebuilds (ios/ and android/ hold one variant at a time)
export PATH=$HOME/.nvm/versions/node/v22.23.2/bin:$PATH
export EXPO_NO_GIT_STATUS=1 CI=1 LANG=en_US.UTF-8 ANDROID_HOME=$HOME/Library/Android/sdk
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); K=${BENCH_SESSION_KIT:-$R/reports/phone-session-kit}; L=/tmp/s42; v=$1; tag=$2
[ -f "$R/bench/tools/phone-kit/local.env" ] && . "$R/bench/tools/phone-kit/local.env"  # BENCH_APPLE_TEAM (not in git)
cd $R/bench/apps/rn
ts(){ date +%H:%M:%S }
if [ "$3" != ios-only ]; then
echo "[$(ts)] android $v: prebuild"
node scripts/variant.js $v > $L/android-$v-prebuild.log 2>&1 && BENCH_VARIANT=$v npx expo prebuild --clean --platform android >> $L/android-$v-prebuild.log 2>&1 || echo "[$(ts)] ANDROID PREBUILD FAILED"
echo "[$(ts)] android $v: gradle"
(cd android && BENCH_VARIANT=$v ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a > $L/android-$v-gradle.log 2>&1) \
  && cp android/app/build/outputs/apk/release/app-release.apk $K/apk/android-$v-release-$tag.apk && echo "[$(ts)] ANDROID BUILD OK" || echo "[$(ts)] ANDROID BUILD FAILED"
fi
if [ "$3" != android-only ]; then
echo "[$(ts)] ios $v: prebuild"
node scripts/variant.js $v > $L/ios-$v-prebuild.log 2>&1 && BENCH_VARIANT=$v npx expo prebuild --clean --platform ios >> $L/ios-$v-prebuild.log 2>&1 || echo "[$(ts)] IOS PREBUILD FAILED"
echo "[$(ts)] ios $v: xcodebuild"
BENCH_VARIANT=$v xcodebuild -workspace ios/Bench$v.xcworkspace -scheme Bench$v -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' ARCHS=arm64 CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM=${BENCH_APPLE_TEAM:?set BENCH_APPLE_TEAM in bench/tools/phone-kit/local.env} \
  CODE_SIGN_ENTITLEMENTS=$K/empty.entitlements -allowProvisioningUpdates -derivedDataPath $L/dd-$v-ios-$tag build > $L/ios-$v-xcodebuild.log 2>&1 \
  && cp -R $L/dd-$v-ios-$tag/Build/Products/Release-iphoneos/Bench$v.app $L/Bench$v-$tag.app && echo "[$(ts)] IOS BUILD OK" || echo "[$(ts)] IOS BUILD FAILED"
fi
echo "##### BUILD DONE $(ts)"
