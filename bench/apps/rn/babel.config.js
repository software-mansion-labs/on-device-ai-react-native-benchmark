module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-executorch requires react-native-worklets/plugin as the LAST plugin.
    plugins: ['react-native-worklets/plugin'],
  };
};
