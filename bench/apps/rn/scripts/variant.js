#!/usr/bin/env node
// Usage: node scripts/variant.js <main|onnx|native|ra>
// Writes package.json -> expo.autolinking.exclude so that only this variant's native packages
// are linked. Expo autolinking reads this from package.json, not from app.config.ts, hence the script.
const fs = require('fs');
const path = require('path');

const variants = require('../variants.json');
const variant = process.argv[2] || process.env.BENCH_VARIANT || 'main';
if (!variants[variant]) {
  console.error(`unknown variant "${variant}"; known: ${Object.keys(variants).filter((k) => !k.startsWith('_')).join(', ')}`);
  process.exit(2);
}
const all = [...new Set(Object.entries(variants).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v))];
// B6: `_unlinked` lists native packages present in node_modules (auto-installed npm peers) that no variant links.
const unlinked = variants._unlinked || [];
// B6: BENCH_EXCLUDE=<pkg>[,<pkg>] drops packages of this variant from the build (same variable in app.config.ts). Needed
// on Android, where onnxruntime-react-native and react-native-sherpa-onnx cannot share one APK (both ship
// libonnxruntime.so with different symbol versions, see docs/tools/react-native-sherpa-onnx.md).
const dropped = (process.env.BENCH_EXCLUDE || '').split(',').map((s) => s.trim()).filter(Boolean);
const exclude = [...new Set([...all.filter((p) => !variants[variant].includes(p)), ...unlinked, ...dropped])].sort();

const pkgPath = path.join(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
// B12: `_ios_exclude.<variant>` = packages linked on Android only (expo.autolinking.ios.exclude, platform-specific key).
const iosOnlyExclude = ((variants._ios_exclude || {})[variant] || []).filter((p) => !exclude.includes(p));
const autolinking = { ...((pkg.expo || {}).autolinking || {}), exclude };
if (iosOnlyExclude.length) autolinking.ios = { exclude: [...exclude, ...iosOnlyExclude].sort() };
else delete autolinking.ios;
pkg.expo = { ...(pkg.expo || {}), autolinking };
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
console.log(`variant ${variant}: excluded ${exclude.length} package(s) from autolinking${dropped.length ? ` (BENCH_EXCLUDE: ${dropped.join(', ')})` : ''}${iosOnlyExclude.length ? `; iOS also excludes ${iosOnlyExclude.join(', ')}` : ''}`);
