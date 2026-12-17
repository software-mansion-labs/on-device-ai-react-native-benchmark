#!/usr/bin/env bash
# Downloads the MediaPipe Tasks iOS xcframeworks of the SPM package `MediaPipeTasks` at tag v$VERSION
# (https://github.com/google-ai-edge/mediapipe/blob/v$VERSION/Package.swift) into ios/Frameworks and verifies every
# zip against the SHA-256 checksum pinned in that Package.swift (the same check SwiftPM does). Idempotent: skips the
# download when ios/Frameworks/.version already says $VERSION. Run by ios/MediapipeBridge.podspec at `pod install` when missing.
set -euo pipefail
VERSION="1.2.2"
BASE="https://dl.google.com/cpdc/20261102-135238"
# name|sha256 (copied from Package.swift at v1.2.2)
ZIPS=(
  "MediaPipeTasksCommon|3ed9b3dab1008549c60cfe994a7601a3aa5f45e84dc4542c7996d840230bb47a"
  "MediaPipeTaskGraphs|eaf541888b07d5e748d93c9d1d76ee3d2418281b0bd38973d1818fb2805c4723"
  "MediaPipeTasksVision|6432a8780c5147211181039b3f9e4e1925b405e0460d43665a5510d0a941b554"
  "MediaPipeTasksText|9a05a58ab2e4674c60747ef420eee4f71bc4bb2582d7dbfc765acc1ca5da8923"
  "MediaPipeTasksAudio|e778f494c79dfe7d7dd2668d4405a2a29d4fae38ed88c29f24b3ae8ea916f603"
  "MediaPipeTasksRetrieval|27d7a20be92b58c5214aec2198f3f334de2504667e003f9fdde2bb5988cbe3f1"
  "MediaPipeTasksDecision|b633dfd32ed160c55373c886c671d9bf0964b00c3421d900c6f9d2a86e3723f5"
)
DIR="$(cd "$(dirname "$0")/.." && pwd)/ios/Frameworks"
if [[ -f "$DIR/.version" && "$(cat "$DIR/.version")" == "$VERSION" ]]; then
  echo "mediapipe-bridge: MediaPipeTasks $VERSION xcframeworks already in $DIR"; exit 0
fi
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$DIR"
for entry in "${ZIPS[@]}"; do
  name="${entry%%|*}"; sha="${entry##*|}"; zip="$name-$VERSION.xcframework.zip"
  echo "mediapipe-bridge: downloading $zip"
  curl -fsSL "$BASE/$zip" -o "$TMP/$zip"
  got="$(shasum -a 256 "$TMP/$zip" | cut -d' ' -f1)"
  if [[ "$got" != "$sha" ]]; then echo "mediapipe-bridge: checksum mismatch for $zip: $got != $sha" >&2; exit 1; fi
  unzip -oq "$TMP/$zip" -d "$DIR"
done
echo "$VERSION" > "$DIR/.version"
echo "mediapipe-bridge: MediaPipeTasks $VERSION xcframeworks ready in $DIR"
