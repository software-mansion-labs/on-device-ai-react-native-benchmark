// B12: @runanywhere/core 0.20.27 ships TypeScript sources (package `types` = src/index.ts) and imports the type
// `NitroModulesProxy` from 'react-native-nitro-modules/lib/typescript/NitroModulesProxy', a path that exists in
// nitro-modules 0.33 but not in the 0.37.2 linked in `main` (there it comes from 'nitro-core'). Type-only import, erased
// at runtime; mapped here (tsconfig paths) so `tsc --noEmit` passes.
export type { NitroModulesProxy } from 'react-native-nitro-modules';
