// B5: react-native-fast-tflite 3.0.1 loads a model on Android with `URL(path).readBytes()` (HybridAssetLoader.kt), i.e.
// the whole file passes through the Java heap (ByteArrayOutputStream + copy) before it reaches the native ArrayBuffer.
// RF-DETR Nano fp32 (110 MB) then fails with `java.lang.OutOfMemoryError: Failed to allocate a 110208048 byte allocation
// ... growth limit 201326592` on the emulator. `android:largeHeap="true"` raises the per-app heap limit (512 MB there).
const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

module.exports = function withLargeHeap(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:largeHeap'] = 'true';
    return cfg;
  });
};
