# MLX memory fix for react-native-executorch 1.0.0

State on 2026-12-17. Short version and what an agent should do: `AGENTS.md` at the repository root.

## The problem

On the MLX backend the released react-native-executorch 1.0.0 keeps memory for every new prompt length and never
releases it, until iOS ends the app
([issue #1687](https://github.com/software-mansion/react-native-executorch/issues/1687)). With Qwen3 1.7B on an
iPhone 17 the app was ended after 7 to 14 prompts at about 3.3 GB. The run `2026-12-07-rne-100` therefore measured
Qwen3 on MLX in plans of five cases.

## What the published MLX rows were measured on

The run `2026-12-09-rne-mlxfix` used the released 1.0.0 with one file replaced:
`node_modules/react-native-executorch/third-party/ios/MLXBackend.xcframework/ios-arm64/libMLXBackend.a`, rebuilt from
commit [`630a3b0a3739`](https://github.com/borys3kk/swm_executorch/commit/630a3b0a373926b6359094f77df6ef10608ace03)
("MLX: default the buffer cache limit to 256 MB", branch `borys3kk-fix-mlx-memory` of the fork
`borys3kk/swm_executorch`). In that commit the 256 MB limit of the MLX buffer cache is the default, built into the
backend; nothing is set in the app.

| File | SHA-256 |
|---|---|
| Released with 1.0.0 | `a793c7139e6d043f763d06ff5c7e44aa8e7ce4ef4a8ee72410e9844b44e92a62` |
| With the fix (what the MLX rows ran on) | `c82b58947e3ffe9d1614e24985c58d140b9f9343be28bc30680f1d3306c4894e` |

## The fix that was merged is a different one

The change went upstream in another form.
[software-mansion-labs/executorch PR #33](https://github.com/software-mansion-labs/executorch/pull/33) was rewritten
and merged on 2026-12-15 as "[MLX] Add a cache_limit_bytes runtime option": the limit is applied only when the caller
passes the option, and without it the backend behaves as before. The released 1.0.0 does not pass it. The side of
react-native-executorch is in [PR #1718](https://github.com/software-mansion/react-native-executorch/pull/1718) (cap
the cache at 256 MB with a backend option) and
[PR #1719](https://github.com/software-mansion/react-native-executorch/pull/1719) (native libraries 1.0.3); both were
open on 2026-12-17.

So there are two ways to get an app without the memory growth:

- **A. Build commit `630a3b0a3739`** and replace the one file, as below. This is what the published rows ran on.
- **B. Build the merged state and also pass the option from react-native-executorch** (the change of PR #1718), which
  means rebuilding its C++ code too. The merged backend alone does not help: in the run `2026-12-14-rne-mlx-1711`
  (iPhone 17, GSM8K 100, Qwen3 on MLX) the library with the option but without the react-native-executorch side was
  ended after 29 of 100 cases at 3.3 GB; with the react-native-executorch side all 100 passed at 1.45 to 1.57 GB.

## Before you build: check whether the fix is already released

Everything below describes 2026-12-17. Building the file by hand is only needed while no release of
react-native-executorch contains the fix, so check first:

```sh
npm view react-native-executorch versions --json | tail -5        # anything stable after 1.0.0?
gh issue view 1687 --repo software-mansion/react-native-executorch --json state,closedAt
gh pr view 1718 --repo software-mansion/react-native-executorch --json state,mergedAt
gh pr view 1719 --repo software-mansion/react-native-executorch --json state,mergedAt
```

- **PR #1718 and #1719 merged and a stable version published after the merge**: the fix is in the main repository.
  Do not build anything; install that version, confirm with the check at the end of this file, and say that the
  measurement is on a newer version than the pinned 1.0.0.
- **Merged but not yet in a stable release**: a nightly version may contain it (`npm view` lists them). Prefer the
  nightly over a hand-built file, and name the exact version.
- **Still open**: build the file as below.

Whatever you find, tell the user which case it was, and update this file and the section in `AGENTS.md`.

## Building the file (way A)

Tools: cmake 3.31, Xcode, a Python with PyYAML.

```sh
# the directory has to be called "executorch" (CMake checks it)
git clone --depth 1 -b borys3kk-fix-mlx-memory https://github.com/borys3kk/swm_executorch.git executorch
cd executorch            # commit 630a3b0a3739
git submodule update --init --depth 1 third-party/flatbuffers third-party/flatcc third-party/ios-cmake \
  third-party/json third-party/gflags third-party/pocketfft backends/mlx/third-party/mlx \
  backends/xnnpack/third-party/cpuinfo backends/xnnpack/third-party/pthreadpool \
  backends/xnnpack/third-party/FP16 backends/xnnpack/third-party/FXdiv kernels/optimized/third-party/eigen
cmake --preset ios -B ../build-ios -DPYTHON_EXECUTABLE=<python with PyYAML> \
  -DEXECUTORCH_BUILD_MLX=ON -DEXECUTORCH_BUILD_XNNPACK=OFF -DEXECUTORCH_BUILD_COREML=OFF -DEXECUTORCH_BUILD_MPS=OFF \
  -DEXECUTORCH_BUILD_KERNELS_TORCHAO=OFF -DEXECUTORCH_BUILD_KERNELS_LLM=OFF -DEXECUTORCH_BUILD_EXTENSION_LLM=OFF \
  -DEXECUTORCH_BUILD_EXTENSION_LLM_RUNNER=OFF -DEXECUTORCH_BUILD_EXTENSION_LLM_APPLE=OFF \
  -DEXECUTORCH_BUILD_EXTENSION_IMAGE=OFF -DCMAKE_BUILD_TYPE=Release
cmake --build ../build-ios --target mlxdelegate --config Release -j 8
# result: ../build-ios/backends/mlx/Release-iphoneos/libmlxdelegate.a (arm64)
```

The whole xcframework is not rebuilt. Three object files of the new `libmlxdelegate.a` replace their counterparts in
a copy of the released library, which also holds MLX itself:

```sh
D=node_modules/react-native-executorch/third-party/ios/MLXBackend.xcframework/ios-arm64
cp $D/libMLXBackend.a libMLXBackend.a.orig          # keep the released file
cp libMLXBackend.a.orig libMLXBackend.a.fix
mkdir swap && cd swap && ar x ../build-ios/backends/mlx/Release-iphoneos/libmlxdelegate.a
ar r ../libMLXBackend.a.fix MLXBackend.o MLXLoader.o mlx_mutable_state.o && ranlib ../libMLXBackend.a.fix
cp ../libMLXBackend.a.fix $D/libMLXBackend.a
```

Then rebuild the iOS app (`xcodebuild` of the existing workspace; no `pod install`, no new prebuild: the library is
linked statically from that path).

- Only the device slice (`ios-arm64`) is replaced. The simulator slice stays as released, so the simulator does not
  have the fix.
- No header changes, nothing set in code or through an environment variable.
- `npm install` puts the released file back. Check which file is installed with `shasum -a 256` against the table
  above; a build of your own will not have the same hash as ours.

## How to tell that it works

- Without the fix: memory grows with every new prompt length; a whole dataset plan on MLX does not finish.
- With the fix (run `2026-12-09-rne-mlxfix`): every Qwen3 MLX plan ran through in one piece (GSM8K 100, IFEval 100,
  BFCL 100, structured output 100, chat latency, engine). Peak memory 1.58 to 2.37 GB against 2.13 to 3.02 GB; after
  releasing the model 0.39 to 1.09 GB against 2.1 to 2.9 GB. Quality unchanged (GSM8K 59, IFEval 55, BFCL 67).
- Control (run `2026-12-09-rne-mlxbase`): the same build procedure from the base commit of the branch, without the
  limit, shows the growth again.
- The engine test `2026-12-17-rne-engine-n20` ran on the same file: 20 of 20 runs on both prompts, peak 1.40 to
  1.52 GB.

A check of your own: one plan of more than 15 different prompts on MLX, and `memory.peakMb` of the results staying
flat over the plan.
