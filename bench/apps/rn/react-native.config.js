// B4: onnxruntime-react-native 1.24.3 ships a legacy `unimodule.json`, so Expo autolinking classifies it as an Expo
// module (with no Expo module classes) and the React Native autolinker then skips it on Android ("Expo module with a
// gradle file"): the Gradle project is built, but OnnxruntimePackage never reaches PackageList and
// `NativeModules.Onnxruntime` is null at runtime ("Cannot read property 'install' of null"). An explicit Android entry
// here makes the RN autolinker register the package. Variants that exclude the package (expo.autolinking.exclude)
// ignore this.
// B6: `ios: null` (B4) also removed the pod from a fresh `expo prebuild --clean`: Expo autolinking does not list the
// package as an Expo module on iOS either, so the RN autolinker is the only thing that adds the pod, and `ios: null`
// told it not to ("Cannot read property 'install' of null" on the simulator). B4's iOS builds presumably came from an ios/ folder
// generated before this file existed. The iOS entry is now left to the default.
module.exports = {
  dependencies: {
    'onnxruntime-react-native': { platforms: { android: {} } },
  },
};
