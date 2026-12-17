// B4 build fixes for onnxruntime-react-native 1.24.3 on Expo SDK 58 / RN 0.88 (variant `onnx` only).
//
// 1. Native version pin. The package does not pin its native runtime. The podspec depends on `onnxruntime-c` with no
// version (CocoaPods resolves the newest release, 1.30.0 on 2026-11-06) and android/build.gradle extracts
// `com.microsoft.onnxruntime:onnxruntime-android:latest.integration` (1.31.1 on 2026-11-06). This plugin pins both to
// the npm package version, so the binary runs the ONNX Runtime the package was released with (decision 4 in `bench/docs/PLAN.md`).
// 2. Gradle 9: android/build.gradle calls `VersionNumber.parse()` (org.gradle.util.VersionNumber, removed in Gradle 9):
//    "Could not get unknown property 'VersionNumber'". A root-project `ext.VersionNumber` shim (GradleVersion, a public
//    Comparable) is found by the library script's dynamic property lookup.
// 3. iOS bridgeless: ios/OnnxruntimeModule.mm casts the module's bridge to `RCTCxxBridge` to get the JSI runtime;
//    RN 0.88 has no RCTCxxBridge ("unknown type name 'RCTCxxBridge'"). In bridgeless mode the bridge is an
//    RCTBridgeProxy, which still implements `-(void *)runtime` and `jsCallInvoker`, so the cast is replaced by a
//    protocol cast. Applied to node_modules at prebuild, idempotently, only for this exact package version.
const { withAndroidManifest, withAppBuildGradle, withDangerousMod, withProjectBuildGradle } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const fs = require('fs');
const path = require('path');

const ORT_VERSION = require('onnxruntime-react-native/package.json').version;

const MM_OLD = `    RCTCxxBridge* cxxBridge = (RCTCxxBridge*)_bridge;
    if (cxxBridge == nil) {
      return @false;
    }

    auto jsiRuntime = (facebook::jsi::Runtime*)cxxBridge.runtime;`;
const MM_NEW = `    // bench B4 patch: RN 0.88 has no RCTCxxBridge; the bridgeless RCTBridgeProxy implements -runtime.
    id<BenchOrtRuntimeHolder> cxxBridge = (id<BenchOrtRuntimeHolder>)_bridge;
    if (cxxBridge == nil) {
      return @false;
    }

    auto jsiRuntime = (facebook::jsi::Runtime*)[cxxBridge runtime];`;
const MM_PROTO_ANCHOR = '@implementation OnnxruntimeModule';
const MM_PROTO = `// bench B4 patch
@protocol BenchOrtRuntimeHolder
- (void *)runtime;
@end

@implementation OnnxruntimeModule`;

function patchIosModule() {
  const pkgDir = path.dirname(require.resolve('onnxruntime-react-native/package.json'));
  const file = path.join(pkgDir, 'ios', 'OnnxruntimeModule.mm');
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('bench B4 patch')) return;
  if (ORT_VERSION !== '1.24.3' || !src.includes(MM_OLD)) {
    throw new Error(`withOnnxruntimeFixes: OnnxruntimeModule.mm of onnxruntime-react-native ${ORT_VERSION} does not match the 1.24.3 patch`);
  }
  src = src.replace(MM_OLD, MM_NEW).replace(MM_PROTO_ANCHOR, MM_PROTO);
  fs.writeFileSync(file, src);
}

function withOnnxruntimeFixes(config) {
  config = withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      const src = fs.readFileSync(podfile, 'utf8');
      const out = mergeContents({
        src,
        newSrc: `  pod 'onnxruntime-c', '${ORT_VERSION}'`,
        tag: 'bench-ort-native-pin',
        anchor: /^target .+ do$/,
        offset: 1,
        comment: '  #',
      });
      fs.writeFileSync(podfile, out.contents);
      patchIosModule();
      return cfg;
    },
  ]);
  config = withProjectBuildGradle(config, (cfg) => {
    cfg.modResults.contents = mergeContents({
      src: cfg.modResults.contents,
      newSrc: 'ext.VersionNumber = new Expando(parse: { String v -> org.gradle.util.GradleVersion.version(v) })',
      tag: 'bench-ort-gradle9-versionnumber',
      anchor: /^allprojects \{/,
      offset: 0,
      comment: '//',
    }).contents;
    cfg.modResults.contents = mergeContents({
      src: cfg.modResults.contents,
      newSrc: [
        'subprojects {',
        '  configurations.configureEach {',
        '    resolutionStrategy.eachDependency { details ->',
        "      if (details.requested.group == 'com.microsoft.onnxruntime' && details.requested.name.startsWith('onnxruntime-android')) {",
        `        details.useVersion('${ORT_VERSION}')`,
        "        details.because('B4: pin native ONNX Runtime to the onnxruntime-react-native version')",
        '      }',
        '    }',
        '  }',
        '}',
      ].join('\n'),
      tag: 'bench-ort-native-pin',
      anchor: /^allprojects \{/,
      offset: 0,
      comment: '//',
    }).contents;
    return cfg;
  });
  // QNN build (BENCH_ORT_QNN=1, together with "onnxruntimeUseQnn": "true" in package.json, the package's
  // own switch). The package pulls onnxruntime-android-qnn with `@aar` (no transitive dependencies), so the Qualcomm
  // runtime the artifact's POM declares (com.qualcomm.qti:qnn-runtime 2.42.0: libQnnHtp.so, HTP skel/stub libs) has to
  // be an app dependency. The HTP backend loads its skel library on the DSP from the app's native lib dir, so native
  // libs must be extracted, and Android 12+ needs libcdsprpc.so declared.
  if (process.env.BENCH_ORT_QNN === '1') {
    config = withAppBuildGradle(config, (cfg) => {
      cfg.modResults.contents = mergeContents({
        src: cfg.modResults.contents,
        newSrc: [
          "dependencies { implementation 'com.qualcomm.qti:qnn-runtime:2.42.0' }",
          'android { packagingOptions { jniLibs { useLegacyPackaging = true } } }',
        ].join('\n'),
        tag: 'bench-ort-qnn-runtime',
        anchor: /^dependencies \{/m,
        offset: 0,
        comment: '//',
      }).contents;
      return cfg;
    });
    config = withAndroidManifest(config, (cfg) => {
      const app = cfg.modResults.manifest.application[0];
      app.$['android:extractNativeLibs'] = 'true';
      const libs = (app['uses-native-library'] = app['uses-native-library'] || []);
      for (const name of ['libcdsprpc.so', 'libOpenCL.so']) {
        if (!libs.some((l) => l.$['android:name'] === name)) libs.push({ $: { 'android:name': name, 'android:required': 'false' } });
      }
      return cfg;
    });
  }
  return config;
}

module.exports = withOnnxruntimeFixes;
