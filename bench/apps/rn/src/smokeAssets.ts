import { Asset } from 'expo-asset';

/**
 * Fixed smoke inputs from bench/data/smoke (one small model and input per task family), bundled as Metro assets so every
 * variant binary ships them. Returns a plain file path usable by react-native-blob-util.
 */
const SMOKE_MODULES = {
  wav: require('../../../data/smoke/librispeech-1188-133604-0022-16k.wav'),
  image: require('../../../data/smoke/person-text-09633b5033c39b07.jpg'),
} as const;

export type SmokeAssetKey = keyof typeof SMOKE_MODULES;

const cache = new Map<SmokeAssetKey, string>();

export async function smokeAssetPath(key: SmokeAssetKey): Promise<string> {
  const hit = cache.get(key);
  if (hit) return hit;
  const asset = Asset.fromModule(SMOKE_MODULES[key]);
  // Android release builds embed images as drawable resources; expo-asset then marks them downloaded with
  // localUri = the bare resource name (no scheme), which is not a file. Force the native copy to the cache dir.
  if (asset.localUri && !asset.localUri.includes(':')) {
    asset.downloaded = false;
    asset.localUri = null;
  }
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const path = uri.replace(/^file:\/\//, '');
  cache.set(key, path);
  return path;
}

export const SMOKE_TRANSCRIPT_WORD = 'conquer';
