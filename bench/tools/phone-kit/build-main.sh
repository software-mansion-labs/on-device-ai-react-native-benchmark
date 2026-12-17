#!/bin/zsh
# Builds the `main` variant for the S23 (APK) and the iPhone (.app). ios/ is already the main prebuild; android/ is re-prebuilt.
export PATH=$HOME/.nvm/versions/node/v22.23.2/bin:$PATH
export EXPO_NO_GIT_STATUS=1 CI=1 LANG=en_US.UTF-8 ANDROID_HOME=$HOME/Library/Android/sdk
R=$(git -C "$(dirname "$0")" rev-parse --show-toplevel); K=${BENCH_SESSION_KIT:-$R/reports/phone-session-kit}; L=/tmp/s42; tag=$1
[ -f "$R/bench/tools/phone-kit/local.env" ] && . "$R/bench/tools/phone-kit/local.env"  # BENCH_APPLE_TEAM (not in git)
cd $R/bench/apps/rn
ts(){ date +%H:%M:%S }
if [ "$2" != ios-only ]; then
echo "[$(ts)] android main: prebuild"
node scripts/variant.js main > $L/android-main-prebuild.log 2>&1 && BENCH_VARIANT=main npx expo prebuild --clean --platform android >> $L/android-main-prebuild.log 2>&1 || { echo "[$(ts)] ANDROID PREBUILD FAILED"; }
echo "[$(ts)] android main: gradle"
(cd android && BENCH_VARIANT=main ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a -Pexpo.useLegacyPackaging=true > $L/android-main-gradle.log 2>&1) \
  && cp android/app/build/outputs/apk/release/app-release.apk $K/apk/android-main-release-$tag.apk && echo "[$(ts)] ANDROID BUILD OK" || echo "[$(ts)] ANDROID BUILD FAILED"
fi
if [ "$2" != android-only ]; then
if [ "$3" = prebuild-ios ]; then
echo "[$(ts)] ios main: prebuild"
node scripts/variant.js main > $L/ios-main-prebuild.log 2>&1 && BENCH_VARIANT=main npx expo prebuild --clean --platform ios >> $L/ios-main-prebuild.log 2>&1 || echo "[$(ts)] IOS PREBUILD FAILED"
fi
echo "[$(ts)] ios main: xcodebuild"
BENCH_VARIANT=main xcodebuild -workspace ios/Benchmain.xcworkspace -scheme Benchmain -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' ARCHS=arm64 CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM=${BENCH_APPLE_TEAM:?set BENCH_APPLE_TEAM in bench/tools/phone-kit/local.env} \
  CODE_SIGN_ENTITLEMENTS=$K/empty.entitlements -allowProvisioningUpdates -derivedDataPath $L/dd-main-ios-$tag build > $L/ios-main-xcodebuild.log 2>&1 \
  && echo "[$(ts)] IOS BUILD OK $(du -sh $L/dd-main-ios-$tag/Build/Products/Release-iphoneos/Benchmain.app | cut -f1)" || echo "[$(ts)] IOS BUILD FAILED"
fi
echo "##### BUILD DONE $(ts)"
