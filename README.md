# On-device AI in React Native: Benchmark

14 on-device AI libraries for React Native, measured on an iPhone 17 and a Galaxy S23. The bench app, the tooling and every raw result.

## Navigation

  - [:bar_chart: Results in short](#bar_chart-results-in-short)
  - [:microscope: What is measured](#microscope-what-is-measured)
  - [:package: Libraries](#package-libraries)
  - [:compass: Find your way around](#compass-find-your-way-around)
  - [:robot: For AI agents](#robot-for-ai-agents)
  - [:hammer_and_wrench: Run it yourself](#hammer_and_wrench-run-it-yourself)
  - [:warning: Limits](#warning-limits)
  - [:page_facing_up: License](#page_facing_up-license)

## :bar_chart: Results in short

The best option we found per task, on each phone, with the operating system's built-in model next to it where one exists. Numbers are medians for the pinned library versions, as of 2026-12-17. They are not comparable between the two phones.

### iPhone 17

| Task | Best open model | Apple built-in |
|---|---|---|
| Chat (Qwen3 1.7B) | Five GPU paths at 44–48 tokens/s: llama.rn, `@react-native-ai/llama` and RunAnywhere on Metal, react-native-litert-lm on Metal (least memory, 1.1 GB), react-native-executorch on MLX (1.5 GB) | Apple Foundation Models, 62–72 words/s, refuses 1–7 % |
| JSON extraction | llama.rn or react-native-litert-lm, 100 % schema-valid, 2.3–3.1 s | 98–99 %, 1.2–1.6 s |
| Tool calling | llama.rn on Metal, 95 %, 1.1 s | 80–87 %, 0.5–0.6 s to the call |
| File transcription | whisper.rn on Metal (WER 4.5 %, RTF 0.031) or react-native-executorch on Core ML (4.3 %, 0.041) | SpeechTranscriber, WER 1.9 %, RTF 0.031 |
| Live transcription | react-native-sherpa-onnx Zipformer, 54 ms lag, WER 4 % | – |
| Text-to-speech | RunAnywhere Piper (MOS 3.7, RTF 0.06), MediaPipe Kokoro on GPU (MOS 3.6, RTF 0.10), react-native-executorch Kokoro on Core ML (MOS 3.0, RTF 0.16, streams) | Apple voice, RTF 0.015, MOS 2.5 |
| Embeddings | react-native-executorch MiniLM on Core ML, 2.8 ms/text (nDCG 0.58), or llama.rn on Metal, 3.9 ms/text (nDCG 0.62) | NLContextualEmbedding, nDCG 0.135: not a retrieval model |
| Photo Q&A (Gemma 4 E2B) | react-native-litert-lm on Metal, 61 %, 2.3 s | – |
| Detection | react-native-executorch YOLO26n on Core ML, 6.0 ms, mAP 43 % | – |
| Faces | react-native-executorch BlazeFace, AP50 51 %, 7.4 ms | Apple Vision, AP50 54 %, 7.5 ms |
| OCR | react-native-executorch PP-OCRv6: CER 15 % in 1.6 s (XNNPACK) or 22 % in 0.4 s (Core ML) | Apple Vision, CER 15 %, 0.5 s |

### Galaxy S23

Gemini Nano is not available on this phone, so the text tasks have no built-in row.

| Task | Best open model | Android built-in |
|---|---|---|
| Chat (Qwen3 1.7B) | llama.rn on the Hexagon NPU (first token in 83 ms on a short prompt, 23 tokens/s); on the CPU react-native-executorch (299 ms, 2.1 GB) | – |
| JSON extraction | llama.rn on the Hexagon NPU, 100 %, 3.4 s | – |
| Tool calling | llama.rn on the Hexagon NPU, 95 %, 1.7 s | – |
| File transcription | react-native-executorch on QNN (WER 4.3 %, RTF 0.077, long files too) or react-native-sherpa-onnx (clips, RTF 0.12) | ML Kit through expo-ai-kit, WER 5.9 %, RTF 1.0 |
| Live transcription | react-native-sherpa-onnx Zipformer, 75 ms lag, WER 4 % | – |
| Text-to-speech | RunAnywhere Piper (MOS 3.8, RTF 0.12) or MediaPipe Kokoro on GPU (MOS 3.6, RTF 0.15) | – |
| Embeddings | react-native-executorch MiniLM on XNNPACK or llama.rn MiniLM on the Hexagon NPU, both 13.5 ms/text | – |
| Photo Q&A (Gemma 4 E2B) | react-native-litert-lm on OpenCL, 60 %, 6.3 s | – |
| Detection | react-native-executorch YOLO26n on QNN, 15 ms, mAP 43 %, or RF-DETR nano on QNN, 49 ms, mAP 49 % | – |
| Faces | react-native-executorch on XNNPACK or Vulkan, AP50 51 %, 19–21 ms | ML Kit, AP50 65 %, 63 ms |
| OCR | react-native-executorch on XNNPACK, CER 15 %, 5.5 s | ML Kit, CER 20 %, 0.2 s |

What a table like this hides is in the [logs of each library](bench/docs/tools):

  * **Same model, same accuracy**: the same Whisper model gives the same WER in every runtime; the runtimes differ in speed and memory.
  * **Only the first 30 s**: react-native-sherpa-onnx and RunAnywhere transcribe only the first 30 s of a file.
  * **Platform gaps**: react-native-litert-lm drops to 32 % on tool calling on Android; llama.rn cannot load Gemma 4 E2B with images.
  * **MLX needs a fix**: the react-native-executorch MLX rows were measured with a [memory fix](bench/docs/tools/mlx-memory-fix.md) that was not released on 2026-12-17.

Every row can be traced in [`bench/results/summary.csv`](bench/results/summary.csv).

## :microscope: What is measured

  * **Engine level**: the same model in different runtimes, so the cost of the runtime itself is visible.
  * **Task level**: each library with its best model and backend on the same inputs: text generation, structured output, tool calling, speech-to-text, text-to-speech, embeddings, image input, vision and OCR. Quality against latency, per task and per phone.
  * **Developer level**: how much works after install: ready models, backends, install steps, example apps, docs.
  * **Every call is kept**: more than 100,000 single inference runs, each one a JSON file with its timing, memory, backend and output.
  * **Same app, same inputs**: every library runs behind the same adapter interface in one Expo app, in release builds on the phone.

The protocol, the metric definitions and the quality bars are in [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md).

## :package: Libraries

| Library | Version |
|---|---|
| [react-native-executorch](bench/docs/tools/react-native-executorch.md) | 1.0.0 |
| [llama.rn](bench/docs/tools/llama-rn.md) | 0.13.0-rc.9 |
| [`@react-native-ai/llama`](bench/docs/tools/react-native-ai-llama.md) | 0.12.0 |
| [react-native-litert-lm](bench/docs/tools/react-native-litert-lm.md) | 0.8.2 |
| [RunAnywhere](bench/docs/tools/runanywhere.md) | 0.20.27 |
| [whisper.rn](bench/docs/tools/whisper-rn.md) | 0.7.4 |
| [react-native-sherpa-onnx](bench/docs/tools/react-native-sherpa-onnx.md) | 0.4.4 |
| [MediaPipe Tasks](bench/docs/tools/mediapipe-bridge.md) (through a bridge written for this benchmark) | 1.2.2 |
| [onnxruntime-react-native](bench/docs/tools/onnxruntime-react-native.md) | 1.24.3 |
| [react-native-fast-tflite](bench/docs/tools/react-native-fast-tflite.md) | 3.0.1 |
| [`@react-native-ai/apple`](bench/docs/tools/react-native-ai-apple.md) | 0.12.0 |
| [expo-ai](bench/docs/tools/expo-ai.md) | 0.1.2 |
| [expo-local-llm](bench/docs/tools/expo-local-llm.md) | 0.8.1 |
| [expo-ai-kit](bench/docs/tools/expo-ai-kit.md) | 0.18.2 |

Each link is the log of that library: install steps, blockers, findings and known limits.

## :compass: Find your way around

| You want to | Go to |
|---|---|
| See every measured system | [`bench/results/summary.csv`](bench/results/summary.csv), explained in [`bench/docs/RESULTS-GUIDE.md`](bench/docs/RESULTS-GUIDE.md) |
| Understand the method | [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md) |
| Know why a library behaved as it did | [`bench/docs/tools/`](bench/docs/tools) |
| Compare how easy the libraries are to ship | Developer-level tables for [iOS](bench/docs/data/D4-tables-ios.md) and [Android](bench/docs/data/D4-tables-android.md) |
| Browse the raw runs | [`bench/results/README.md`](bench/results/README.md) |
| Read the code of the bench app and the tools | [`bench/README.md`](bench/README.md) |

## :robot: For AI agents

The repository is prepared for coding agents. [`AGENTS.md`](AGENTS.md) holds the map, the commands and the rules for quoting a result; [`llms.txt`](llms.txt) lists the documents. An agent should start from the index tables instead of reading the result files one by one.

## :hammer_and_wrench: Run it yourself

```sh
make setup    # Python environments and npm install
make test     # every test suite; no phone and no dataset needed
make check    # tests + the index matches the result files
```

Rescoring, building the app and measuring on a phone are described in [`bench/docs/RUNNING.md`](bench/docs/RUNNING.md). In short:

1. Build a variant of the app in release and install it.
2. Put the ids of your devices in `bench/tools/driver/devices.local.json`.
3. Fetch the datasets; models are downloaded from the URLs in [`bench/data/models/manifest.json`](bench/data/models/manifest.json).
4. Run a plan from a run's `plans/` directory with the driver, then score it.

Models and datasets are not stored in this repository; their sources, hashes and licences are in the manifests.

## :warning: Limits

  * **Two phones, one unit of each.** Nothing here carries over to another device without measuring it.
  * **Pinned versions.** A number belongs to one library version, one model file, one backend and one phone.
  * **Compare within one phone.** iPhone and Galaxy S23 rows are never ranked against each other.
  * **Some scores cannot be recomputed from a clone.** Synthesized audio and embedding vectors are not stored; their scores are.

## :page_facing_up: License

  * **Code** (`bench/apps`, `bench/packages`, `bench/native`, `bench/tools`): MIT, see [`LICENSE`](LICENSE).
  * **Results and documentation** (`bench/results`, `bench/docs`, `bench/data/structured-output`, `bench/data/developer-level`): CC BY 4.0, see [`LICENSE-DATA`](LICENSE-DATA).
  * **Third-party parts**: vendored scorer code under `bench/tools/scoring/scoring/vendor/` keeps its own licence files; the app in `bench/apps/rn` started from the Expo template (MIT, 650 Industries, Inc.); datasets and models keep the licences recorded in their manifests.

## This benchmark is created by Software Mansion AI Labs

<a href="https://ai.swmansion.com/?utm_source=on-device-ai-react-native-benchmark&utm_medium=readme">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/software-mansion/react-native-executorch/raw/main/docs/static/img/swm_ai_labs_dark.svg">
    <img src="https://github.com/software-mansion/react-native-executorch/raw/main/docs/static/img/swm_ai_labs.svg" alt="Software Mansion AI Labs" width="122" height="80" align="left">
  </picture>
</a>

We're an end-to-end AI development lab focused on local and hybrid AI. We build and fine-tune models, deploy them anywhere and turn them into agents that solve real business problems. [Hire us](https://ai.swmansion.com/?utm_source=on-device-ai-react-native-benchmark&utm_medium=readme#contact).
