import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * One Expo project, several binaries. BENCH_VARIANT selects which native packages are linked
 * (plan 1.2 (build variants)). Packages not in the variant are excluded from autolinking below,
 * so they can stay in package.json without ending up in every binary.
 */
export type BenchVariant = 'main' | 'onnx' | 'native' | 'ra';

const VARIANT = (process.env.BENCH_VARIANT ?? 'main') as BenchVariant;
/**
 * B7: `native` is a Java keyword, so `com.swmansion.bench.native` is not a valid Android namespace / applicationId
 * (Gradle: "'native' is a Java keyword"). Android uses `com.swmansion.bench.nativeapp`; iOS keeps `com.swmansion.bench.native`.
 */
const ANDROID_PACKAGE_SUFFIX = VARIANT === 'native' ? 'nativeapp' : VARIANT;
const KNOWN: BenchVariant[] = ['main', 'onnx', 'native', 'ra'];
if (!KNOWN.includes(VARIANT)) {
  throw new Error(`BENCH_VARIANT must be one of ${KNOWN.join(', ')}, got "${VARIANT}"`);
}

/** Native packages per variant live in variants.json (shared with scripts/variant.js). */
const ALL_VARIANT_PACKAGES = require('./variants.json') as Record<BenchVariant, string[]>;
/**
 * B6: BENCH_EXCLUDE=<pkg>[,<pkg>] removes packages from this variant's build (scripts/variant.js reads the same
 * variable for the autolinking exclude). Android cannot link onnxruntime-react-native and react-native-sherpa-onnx into
 * one APK (both ship lib/<abi>/libonnxruntime.so, exporting VERS_1.24.3 and VERS_1.25.0 symbols respectively), so the
 * Android `onnx` builds drop one of them. The list is baked into `extra.benchExcluded` so the JS skips those adapters.
 */
const BENCH_EXCLUDED: string[] = String(process.env.BENCH_EXCLUDE ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
export const VARIANT_PACKAGES = Object.fromEntries(
  Object.entries(ALL_VARIANT_PACKAGES).map(([k, v]) => [k, Array.isArray(v) ? v.filter((p) => !BENCH_EXCLUDED.includes(p)) : v]),
) as Record<BenchVariant, string[]>;

/** B12: packages of this variant linked on Android only (variants.json `_ios_exclude`, see scripts/variant.js). */
const IOS_EXCLUDE: string[] = ((ALL_VARIANT_PACKAGES as unknown as { _ios_exclude?: Record<string, string[]> })._ios_exclude ?? {})[VARIANT] ?? [];

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `Bench ${VARIANT}`,
  slug: `bench-${VARIANT}`,
  version: '0.1.0',
  orientation: 'portrait',
  scheme: `bench-${VARIANT}`,
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  extra: { benchVariant: VARIANT, benchExcluded: BENCH_EXCLUDED },
  ios: {
    bundleIdentifier: `com.swmansion.bench.${VARIANT}`,
    supportsTablet: false,
    infoPlist: {
      // Models are downloaded over HTTPS only; file access is inside the app sandbox.
      ITSAppUsesNonExemptEncryption: false,
      UIBackgroundModes: ['fetch'],
    },
    entitlements: {
      // A6: Gemma 4 E2B multimodal .pte is 3.62 GB; mapping a file > 2 GB needs extended VA on iOS,
      // and the weights + KV cache exceed the default per-app memory limit.
      'com.apple.developer.kernel.extended-virtual-addressing': true,
      'com.apple.developer.kernel.increased-memory-limit': true,
    },
  },
  android: {
    package: `com.swmansion.bench.${ANDROID_PACKAGE_SUFFIX}`,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    permissions: ['android.permission.INTERNET'],
  },
  plugins: [
    'expo-dev-client',
    [
      'expo-build-properties',
      {
        // B12: every @runanywhere/* podspec declares `platforms ios 17.5` (docs: "Deployment target is 17.5"); CocoaPods
        // refuses a pod whose minimum is above the app's target, so variants that link RunAnywhere build for 17.5.
        ios: { deploymentTarget: VARIANT_PACKAGES[VARIANT].includes('@runanywhere/core') && !IOS_EXCLUDE.includes('@runanywhere/core') ? '17.5' : '17.0' },
        android: {
          minSdkVersion: 26,
          // B2/B3: release builds run R8 (android.enableMinifyInReleaseBuilds); whisper.rn and llama.rn JNI code
          // calls back into these Java classes by name, so their READMEs ask for keep rules.
          extraProguardRules: [
            '-keep class com.rnwhisper.** { *; }',
            '-keep class com.rnllama.** { *; }',
            // B7: expo-ai-kit's consumer rules keep only its own reflective constructors and MediaPipe. With R8 full mode
            // the release APK lost (1) the no-arg constructors of ML Kit's ComponentRegistrar classes (Firebase component
            // discovery: NoSuchMethodException FaceRegistrar.<init>, then NPEs in labelImage / recognizeText / detectFaces),
            // (2) LiteRT-LM's Java methods its JNI calls by name (JNI DETECTED ERROR "mid == null" in
            // nativeCreateConversation -> abort), (3) MediaPipe's reflective lookups (embed():
            // ExceptionInInitializerError: Flogger, used by MediaPipe, loads backend.system.DefaultPlatform by name and R8
            // had renamed it). Inert in variants without these libraries.
            ...(VARIANT_PACKAGES[VARIANT].includes('expo-ai-kit')
              ? [
                  '-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }',
                  '-keep class com.google.mlkit.** { *; }',
                  '-keep class com.google.ai.edge.litertlm.** { *; }',
                  '-keep class * extends com.google.protobuf.GeneratedMessageLite { *; }',
                  '-keep class com.google.common.flogger.** { *; }',
                ]
              : []),
            // B12: @runanywhere/core's consumer-rules.pro keeps PlatformAdapterBridge methods one by one and misses some that
            // its JNI looks up at JNI_OnLoad (release crash: NoSuchMethodError "PlatformAdapterBridge.getDeviceName()" then
            // "getBatteryLevel()F" -> abort). Keep the whole RunAnywhere Java/Kotlin namespace (core + backends).
            ...(VARIANT_PACKAGES[VARIANT].includes('@runanywhere/core') ? ['-keep class com.margelo.nitro.runanywhere.** { *; }'] : []),
            // C7 (B6 finding 11): react-native-sherpa-onnx pulls WorkManager 2.9.1 (via play:asset-delivery) with Room 2.5.0;
            // R8 full mode stripped the no-arg constructor of the generated WorkDatabase_Impl, which Room instantiates by
            // reflection, and the release APK died in androidx.startup's InitializationProvider before JS ran. Next, the
            // package's consumer rules keep only SherpaOnnxArchiveHelper and ai.onnxruntime: sherpa-onnx's JNI reads the
            // Kotlin config classes field by field (GetFieldID "decodingMethod" on OfflineRecognizerConfig -> NoSuchFieldError
            // in every load), so keep the whole com.k2fsa.sherpa.onnx namespace and the module's own classes.
            ...(VARIANT_PACKAGES[VARIANT].includes('react-native-sherpa-onnx')
              ? [
                  '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
                  '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
                  '-keep class com.k2fsa.sherpa.onnx.** { *; }',
                  '-keep class com.sherpaonnx.** { *; }',
                ]
              : []),
          ].join('\n'),
        },
      },
    ],
    // B3: llama.rn config plugin with its defaults (README "Expo"): iOS entitlements (same two keys as above, only
    // when NODE_ENV=production / EAS profile), C++20 for all pods, Android <uses-native-library> for libOpenCL.so
    // and libcdsprpc.so (OpenCL / Hexagon, optional at runtime). Only in the variants that link llama.rn.
    ...(VARIANT_PACKAGES[VARIANT].includes('llama.rn') ? ['llama.rn'] : []),
    // B10: react-native-litert-lm's config plugin with its defaults (README "Expo"): Android minSdk >= 26 and
    // android.kotlinVersion >= 2.3.0 (the litertlm-android 0.18 AAR carries Kotlin 2.4 metadata). Its opt-in iOS memory
    // entitlements are left off (this config already declares both keys; phone builds sign with an empty entitlements
    // file because the Personal Team cannot sign them). The package's own AndroidManifest declares libOpenCL.so.
    ...(VARIANT_PACKAGES[VARIANT].includes('react-native-litert-lm') ? ['react-native-litert-lm'] : []),
    // B4: onnxruntime-react-native build fixes (see the plugin): pin the native ONNX Runtime (onnxruntime-c pod,
    // onnxruntime-android aar) to the npm version, Gradle 9 `VersionNumber` shim, iOS bridgeless JSI install patch.
    // The package's own app.plugin.js is NOT used: autolinking already links it, and its Podfile line points at
    // ../node_modules, which does not exist in this workspace.
    ...(VARIANT_PACKAGES[VARIANT].includes('onnxruntime-react-native') ? ['./plugins/withOnnxruntimeFixes'] : []),
    // B5: react-native-fast-tflite's own Expo plugin: `enableCoreMLDelegate` writes `$EnableCoreMLDelegate=true` at the top
    // of the Podfile (the podspec then adds the TensorFlowLiteC/CoreML subspec and FAST_TFLITE_ENABLE_CORE_ML=1) and links
    // CoreML.framework; `enableAndroidGpuLibraries` adds <uses-native-library android:name="libOpenCL.so"
    // android:required="false"/> so the GPU delegate can open the vendor OpenCL driver on Android 12+.
    ...(VARIANT_PACKAGES[VARIANT].includes('react-native-fast-tflite')
      ? [['react-native-fast-tflite', { enableCoreMLDelegate: true, enableAndroidGpuLibraries: true }] as [string, unknown], './plugins/withLargeHeap']
      : []),
    // B7: expo-ai-kit's config plugin; every feature is off by default. llm = ML Kit Prompt API + LiteRT-LM (Android
    // minSdk 26; iOS downloads the CLiteRTLM xcframework at pod install), speech = ML Kit GenAI speech + RECORD_AUDIO on
    // Android / mic usage string on iOS, vision = the three ML Kit clients we adapt (background removal left out),
    // androidEmbeddings = MediaPipe TextEmbedder (EmbeddingGemma downloaded at runtime). iOS needs no option for vision
    // or embeddings (OS frameworks).
    ...(VARIANT_PACKAGES[VARIANT].includes('expo-ai-kit')
      ? [
          ['expo-ai-kit', { llm: true, speech: true, vision: ['image-labeling', 'text-recognition', 'face-detection'], androidEmbeddings: true }] as [string, unknown],
          // B7: the package does not declare libOpenCL.so, which LiteRT-LM's GPU backend needs on Android 12+.
          './plugins/withOpenClLibrary',
        ]
      : []),
  ],
});
