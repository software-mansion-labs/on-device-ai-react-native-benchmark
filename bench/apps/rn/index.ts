// B1: AI SDK polyfills must load before anything else (react-native-ai.dev/docs/polyfills).
import './polyfills';
import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
