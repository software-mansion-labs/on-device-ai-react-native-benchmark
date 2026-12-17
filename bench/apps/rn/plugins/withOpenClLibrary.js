// B7: LiteRT-LM's Android GPU backend opens the vendor OpenCL driver. Since Android 12 an app can only load a vendor
// public library it declares with <uses-native-library>; expo-ai-kit 0.18.2 does not declare it (neither its manifest
// nor its config plugin), so on the Galaxy S23 LiteRT-LM logged "OpenCL not supported on this platform. Using WebGPU
// instead." and engine creation failed. Same declaration fast-tflite's plugin adds with `enableAndroidGpuLibraries` (B5)
// and the LiteRT-LM Android guide asks for; required="false" keeps the app installable without the driver.
const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

const LIBS = ['libOpenCL.so', 'libOpenCL-car.so', 'libOpenCL-pixel.so'];

module.exports = function withOpenClLibrary(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    const existing = app['uses-native-library'] ?? [];
    for (const name of LIBS) {
      if (!existing.some((e) => e.$['android:name'] === name)) existing.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    app['uses-native-library'] = existing;
    return cfg;
  });
};
