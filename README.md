# On-device AI in React Native: a library benchmark

A benchmark of libraries that run AI models on the phone from a React Native app: text generation, structured output
and tool calling, speech-to-text, text-to-speech, embeddings, image input, vision and OCR. Every library runs in the
same app, on the same inputs, on two phones (iPhone 17 and Galaxy S23), and every timed call is kept as a JSON file.

This repository holds the bench app, the adapters, the datasets' manifests, the scoring and report tools, and the raw
results.

## Start here

- **See the results**: the tables below, then [`bench/results/summary.csv`](bench/results/summary.csv) for every
  measured system (how to read it: [`bench/docs/RESULTS-GUIDE.md`](bench/docs/RESULTS-GUIDE.md)).
- **Understand the method**: [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md).
- **Find out why a library behaved as it did**: its log in [`bench/docs/tools/`](bench/docs/tools).
- **Run it**: [`bench/docs/RUNNING.md`](bench/docs/RUNNING.md).

## Results in short

The best option we found per task, on each phone, with the operating system's built-in model next to it where one
exists. State on 2026-12-17; numbers are medians, valid for the pinned library versions and these two phones, and are
not comparable between the phones. Every row can be traced in `summary.csv`.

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

Things a table like this hides, each described in the logs: the same Whisper model gives the same WER in every
runtime; react-native-sherpa-onnx and RunAnywhere transcribe only the first 30 s of a file; react-native-litert-lm
drops to 32 % on tool calling on Android; llama.rn cannot load Gemma 4 E2B with images; the react-native-executorch
MLX rows need a memory fix that was not released on 2026-12-17 (see [`AGENTS.md`](AGENTS.md)).

## Libraries

react-native-executorch, llama.rn, react-native-litert-lm, whisper.rn, onnxruntime-react-native,
react-native-fast-tflite, react-native-sherpa-onnx, RunAnywhere, `@react-native-ai/apple`, `@react-native-ai/llama`,
expo-ai-kit, expo-ai, expo-local-llm, and MediaPipe Tasks through a bridge written for this benchmark. Versions are
pinned in `bench/apps/rn/package.json`; each library has a log of its install steps, blockers and findings in
`bench/docs/tools/`.

## What is measured

- **Engine level:** the same model in different runtimes, so the cost of the runtime is visible.
- **Task level:** each library with its best model and backend on the same inputs; quality against latency, per task
  and per phone.
- **Developer level:** how much works after install: ready models, backends, install steps, example apps, docs.

The protocol, the datasets per task and the quality bars are in [`bench/docs/PLAN.md`](bench/docs/PLAN.md). Results are
compared within one phone only.

## Where things are

| Path | Content |
|---|---|
| [`bench/docs/METHODOLOGY.md`](bench/docs/METHODOLOGY.md) | Protocol, metric definitions, datasets, quality bars, limits |
| [`bench/docs/RESULTS-GUIDE.md`](bench/docs/RESULTS-GUIDE.md) | How to read the results: the index tables, the layout of a run, the fields of a result file, how the inference runs are counted |
| [`bench/results/summary.csv`](bench/results/summary.csv) | One row per run, system and dataset: medians and quality scores |
| [`bench/docs/RUNNING.md`](bench/docs/RUNNING.md) | Tests, rescoring, the app on a simulator, a measurement on a phone |
| [`AGENTS.md`](AGENTS.md), [`llms.txt`](llms.txt) | Map and working rules for AI agents |
| [`bench/README.md`](bench/README.md) | Layout of the code, requirements, how to build and run the app |
| [`bench/results/README.md`](bench/results/README.md) | Layout of the results and the list of runs |
| [`bench/docs/tools/`](bench/docs/tools) | One log per library |
| [`bench/docs/data/`](bench/docs/data) | Dataset, tooling and developer-level logs and tables |

## Reproducing a measurement

1. Build a variant of the app in release and install it (`bench/README.md`).
2. Put the ids of your devices in `bench/tools/driver/devices.local.json` (`bench/tools/driver/README.md`).
3. Fetch the datasets (`bench/data/datasets/README.md`); models are downloaded from the URLs in
   `bench/data/models/manifest.json`.
4. Run a plan from a run's `plans/` directory with the driver, then score it with `bench/tools/scoring`.

Models and datasets are not stored in this repository; their sources, hashes and licences are in the manifests.

## Licence

- Code (`bench/apps`, `bench/packages`, `bench/native`, `bench/tools`): MIT, see [`LICENSE`](LICENSE).
- Results, documentation and the own structured-output dataset (`bench/results`, `bench/docs`,
  `bench/data/structured-output`, `bench/data/developer-level`): CC BY 4.0, see [`LICENSE-DATA`](LICENSE-DATA).
- Vendored scorer code under `bench/tools/scoring/scoring/vendor/` keeps its own licence files. The app in
  `bench/apps/rn` started from the Expo template (MIT, 650 Industries, Inc.).
- Third-party datasets and models keep the licences recorded in their manifests.
