/**
 * B1: polyfills the Vercel AI SDK (`ai`, used by @react-native-ai/apple) needs on React Native, copied from
 * https://www.react-native-ai.dev/docs/polyfills ("Expo" variant: Expo already provides web streams).
 * Imported first in index.ts. `require` keeps it synchronous and avoids missing type declarations.
 */
import { Platform } from 'react-native';

if (Platform.OS !== 'web') {
  const { polyfillGlobal } = require('react-native/Libraries/Utilities/PolyfillFunctions');
  const { TextEncoderStream, TextDecoderStream } = require('@stardazed/streams-text-encoding');

  // Deviation from the guide: Expo 58's winter runtime already installs a lazy `structuredClone` getter that
  // requires @ungap/structured-clone. Importing that module eagerly here (as the guide does) evaluates its
  // `typeof structuredClone` while it is still loading, re-enters Expo's getter and crashes the bundle with
  // "TypeError: Object.defineProperty() called on non-object". So require it only when the global is missing.
  if (!('structuredClone' in globalThis)) {
    polyfillGlobal('structuredClone', () => require('@ungap/structured-clone').default);
  }
  polyfillGlobal('TextEncoderStream', () => TextEncoderStream);
  polyfillGlobal('TextDecoderStream', () => TextDecoderStream);
}

export {};
