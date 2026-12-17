# buildprobe: `buildTimeClean` and `appSizeDelta` (plan 4.1)

Clean Release builds of one-library "probe" apps. A probe is the bench app with only one library (and its mandatory
native peers) autolinked; `base` links no AI package, `base-nitro` only `react-native-nitro-modules`.
Probe definitions: `probes.json`.

## How a probe is built

`bench/apps/rn` is never touched. Each build rsyncs it (without `ios/`, `android/`, `.expo/`, `dist/`) to the
gitignored sibling `bench/apps/rn-probe` (so `../../..` paths and the root `node_modules` resolve the same), writes a
generated `variants.json` there (`main` = the probe's packages, `native` = every other AI package and peer native),
and runs the app's own `scripts/variant.js main`, so `expo.autolinking.exclude` and the conditional config plugins /
build properties of `app.config.ts` follow the probe's package list (e.g. RunAnywhere raises the iOS deployment
target to 17.5). The app is always `Bench main` / `com.swmansion.bench.main`. The JS is the same in every probe
(Metro bundles everything from `node_modules` whether or not a package is autolinked), so the JS bundle size
cancels out; `size.jsBundleBytes` is recorded to show it.

Steps per build (all output in `bench/apps/rn-probe/.logs/<probe>.<platform>.rN.<timestamp>.log`):

1. `expo prebuild --clean --no-install --platform <p>` (timed, `seconds.prebuild`).
2. iOS: `pod install` (timed separately, `seconds.podInstall`).
3. Clean state: Metro transform cache (`$TMPDIR/metro-*`, `haste-map-*`) removed. iOS: new empty DerivedData
   `/tmp/buildprobe-dd-<probe>-<timestamp>.noindex` (Spotlight skips it). Android: every Gradle output dir of library projects outside the app
   (`build`, `.cxx`, `.gradle`, `.kotlin` under `node_modules` and `bench/native`, shared with the measurement app) is
   moved away: the first time into `bench/apps/rn-probe/.nm-stash` (listed in its `manifest.json`), later deleted;
   `./gradlew --stop` and Kotlin compile daemons killed, so each build pays the same daemon start-up.
4. Cooldown: wait until the 1-minute load average is <= 5 (`BUILDPROBE_COOLDOWN_LOAD`), at most 240 s
   (`BUILDPROBE_COOLDOWN_MAX_S`), so the previous build or `pod install` does not overlap the timed build
   (`cooldownSeconds`, `loadBefore` in the result).
5. Timed build (`seconds.build` = `buildTimeClean`), wall clock of this command only:
   - iOS: `xcodebuild -workspace ios/Benchmain.xcworkspace -scheme Benchmain -configuration Release -sdk iphoneos -arch arm64 -derivedDataPath <dd> CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build`
   - Android: `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a --no-build-cache` (template
     `gradle.properties`: `-Xmx2048m`, parallel, R8 minify on)
6. Sizes. iOS: `appBytes` (sum of file sizes in the `.app`) and `ipaZipBytes` (`zip -qry -X` of `Payload/<App>.app`:
   the IPA equivalent, unsigned, arm64 only), plus executable / Frameworks / JS bundle split. Android: `apkBytes` of
   the arm64-v8a release APK (debug-keystore signed), `soArm64UncompressedBytes` (sum of `lib/arm64-v8a/*.so`,
   uncompressed) with a per-`.so` list, dex and JS bundle sizes. The schema text says IPA/AAB; we report the
   IPA-equivalent zip and the arm64 APK.
7. DerivedData / `android/app/build` / `android/build` deleted (`--keep` keeps them).

Warm (stated in every result `notes`): `~/.gradle` (dependencies, transforms, wrapper), CocoaPods cache, prebuilt
React Native core and Expo precompiled module artifacts, and `.so` files a library extracted into its own package dir
earlier (`react-native-sherpa-onnx/android/src/main/jniLibs`). Each result also has `loadBefore` (`uptime` load
average) and `heavyProcessesBefore` (processes >= 50 % CPU), Xcode / CocoaPods / Gradle / Java / Node versions,
machine model and the versions of the probe's packages; `linkedNatives` lists what autolinking actually resolved.

## Commands

```sh
python3 -I bench/tools/devlevel/buildprobe/buildprobe.py list
python3 -I bench/tools/devlevel/buildprobe/buildprobe.py run <probe> <ios|android> [--rep N] [--force] [--keep]
python3 -I bench/tools/devlevel/buildprobe/buildprobe.py queue <ios|android> [--probes a,b] [--reps-base N] [--force] [--no-restore]
python3 -I bench/tools/devlevel/buildprobe/buildprobe.py summarize
python3 -I bench/tools/devlevel/buildprobe/buildprobe.py restore-nm
```

- `queue` runs every probe of the platform in `probes.json` order, skipping a probe/rep whose result JSON exists
  (resumable; `--force` rebuilds). `--reps-base N` builds `base` and `base-nitro` N times. On Android the queue ends
  with `restore-nm` (stashed Gradle outputs go back into `node_modules`, so the measurement app's next build is
  incremental again); `--no-restore` skips that. Run the two platforms one after the other, never together (one
  working copy, guarded by `bench/apps/rn-probe/.buildprobe.lock`, and parallel builds would distort the times).
- Results: `bench/data/developer-level/_snapshot/buildprobe/<probe>.<platform>.json` (rep N >= 2: `.rN.json`).
  A failed build is a result too: `exitCode`, `failedStage` (`sync`, `prebuild`, `podInstall`, `build`), last 40
  log lines in `logTail`.
- `summarize` writes `bench/data/developer-level/_snapshot/buildprobe-summary.json`: per probe and platform the mean
  (and min / max / stdev over reps) of build seconds and size, `buildTimeClean` (mean absolute build seconds),
  `vsBase` (build seconds delta, size delta in MB = 10^6 B; `appSizeDelta` = `vsBase.sizeDeltaMB`) and, for Nitro
  libraries, `vsBaseNitro`.

## Result sets (`--set`) and re-measuring one library

`--set NAME` (before the sub-command) writes to `_snapshot/buildprobe-NAME/` and `buildprobe-summary-NAME.json` instead of
the first snapshot, so a library can be measured again on a new version, with its own `base` builds of the same day,
without touching the other libraries' numbers. `--gradle-arg=<arg>` (repeatable) adds an argument to the timed Gradle
build; it is recorded in `buildCommand`. For react-native-executorch each result has `packageState`: the content of the
package's `rne-build-config.json` (which backends the build links) and the sha256 of its MLX backend archive.

`remeasure-rne-1.0.0.sh` (2026-12-10) is the run for react-native-executorch 1.0.0: sets `rne-1.0.0` (default backends,
no QNN; base and library twice per platform), `rne-1.0.0-qnn` (Android, QNN, default packaging) and
`rne-1.0.0-qnn-legacy` (Android, QNN, `-Pexpo.useLegacyPackaging=true`, with a base of the same packaging). It puts the
released MLX archive and `enableQnn: false` into `node_modules` for the run and restores both on exit.

Since 2026-12-10 the copy also takes `bench/apps/rn/node_modules` (packages npm does not hoist, at the moment
`@react-native-ai/apple`); without it the iOS bundle step failed for every probe.
