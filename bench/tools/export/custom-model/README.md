# tools/export/custom-model

Scripts of the custom-model export comparison (2026-12-16). Results and commands:
`bench/docs/data/custom-export-log.md`.

| File | What |
|---|---|
| `yolo_parity.py` | YOLO26n: PyTorch against `.pte`, `.onnx`, `.tflite` on the same letterboxed inputs |
| `llm_parity.py` | Qwen3: source model reference (`ref`) and next-token agreement of a GGUF or `.pte` file |
| `litertlm_check.py` | `.litertlm`: greedy generation against the source's continuation (LiteRT-LM Python API) |
| `embed_parity.py` | bge-small: cosine of GGUF / ONNX / `.pte` vectors to the source |
| `guard.sh` | runs a command and kills it when swap grows or free disk falls below a limit |
| `rne-qwen3-wrapper.patch` | 3-line patch of `executorch-export-recipes` @ `4536709d` needed for the Qwen3 export |
| `rne-bge-from-minilm.diff` | the edits that turn the all-MiniLM-L6-v2 recipe into a bge-small recipe |
| `llm-prompts.json`, `embed-texts.json` | inputs of the checks |
| `logs/` | tails of the failed and successful runs, sha256 of every output |

Run every script with `-I` and the Python of the environment that has the runtime (see the log).
