#!/usr/bin/env python3
"""Measure-plan generator (work item D0). Python 3 stdlib only; run with -I:

  python3 -I bench/tools/plans/genplan.py <task> --steps adapter=<id>,model=<id>[,backend=<b>] ... [options]
  python3 -I bench/tools/plans/genplan.py --spec spec.json [options]
  python3 -I bench/tools/plans/genplan.py --preset d1-pilot --platform ios|android [options]

Reads the frozen dataset manifests (bench/data/datasets/manifests) and the downloaded data (raw/), and writes run plans
(packages/schema runplan.schema.json, mode "measure") whose inputs carry everything an adapter needs: `text`, `uri`
(dataset files as `data/<raw path>`, relative to the app's bench root) and `payload`. Input ids follow the C5 contract
(`<datasetKey>:<itemId>`, `dataset` = key). The driver runs the plans unchanged (`driver.py seed-data` first for plans
with dataset files). Pure: no device access. See README.md.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I drops the script dir from sys.path
import datafiles  # noqa: E402

HERE = Path(__file__).resolve().parent
BENCH = HERE.parent.parent
REPO = BENCH.parent
MANIFESTS = datafiles.DATASETS / "manifests"
RAW = datafiles.RAW
STRUCTURED = BENCH / "data" / "structured-output"
VALIDATE_JS = BENCH / "packages" / "schema" / "validate.js"
DEVICES_JSON = BENCH / "tools" / "driver" / "devices.json"

# ---------------------------------------------------------------------------------------------------------------------
# Fixed prompt policy (documented in README.md; changing any of these changes the benchmark)
# ---------------------------------------------------------------------------------------------------------------------

#: One system prompt for every task-level LLM input (plan 3.1 "same system prompt everywhere"): gsm8k, ifeval,
#: chat-latency (and the d1-pilot preset). Not sent with bfcl / structured / vlm / engine inputs (README).
SYSTEM_PROMPT = "You are a helpful assistant. Answer concisely."
#: Appended to every GSM8K question; the C5 extractor reads `#### <number>` first (scoring/tasks/gsm8k.py).
GSM8K_INSTRUCTION = 'Solve the problem step by step. End your answer with a final line of the form "#### <number>".'
#: Appended to every TextVQA question; the scorer takes output.text verbatim, so the prompt must ask for a short answer.
TEXTVQA_INSTRUCTION = "Answer the question using a single word or phrase."
#: Task level (plan 3.1): natural stop, at most 512 new tokens. Structured output: 512 (structured-output/README.md).
LLM_MAX_NEW_TOKENS = 512
#: Engine level (plan 2): 256 new tokens.
ENGINE_MAX_NEW_TOKENS = 256
ENGINE_LENGTHS = (128, 1024)
#: Characters per Qwen3 token used to size the engine prompts. Calibrated on 2026-11-10 with the Qwen3 tokenizer.json
#: (tokenizers 0.23): the generated prompts measure 4.13-4.18 chars/token (README "Engine prompts").
CHARS_PER_TOKEN = 4.15
#: SciFact corpus docs: title + " " + abstract, cut to 600 characters (EmbeddingGemma on LiteRT accepts <= 256 tokens;
#: pre-measurement finding e). Claims are not truncated.
SCIFACT_DOC_CHARS = 600

TASKS = ("gsm8k", "ifeval", "chat-latency", "bfcl", "structured", "stt", "stt-live", "tts", "embed", "vlm",
         "detection", "faces", "ocr", "classification", "engine")
PRESETS = ("d1-pilot",)
DEFAULT_SETTINGS = {"warmups": 3, "repeats": 20, "interleave": True, "measureMemory": True, "stopOnError": False}
#: Adapters that must run in a plan of their own (pre-measurement finding p: Gemma 4 E2B on LiteRT-LM next to other
#: models in one process).
OWN_PLAN_ADAPTERS = ("react-native-litert-lm/vlm",)


class GenError(Exception):
    pass


# ---------------------------------------------------------------------------------------------------------------------
# data access
# ---------------------------------------------------------------------------------------------------------------------

def load_json(p: Path) -> Any:
    with open(p) as f:
        return json.load(f)


def read_jsonl(p: Path) -> list[dict]:
    if not p.is_file():
        raise GenError(f"{p} missing: download the dataset (bench/data/datasets/README.md)")
    with open(p) as f:
        return [json.loads(line) for line in f if line.strip()]


def manifest_items(key: str) -> list[dict]:
    return load_json(MANIFESTS / f"{key}.json")["items"]


def raw_by_id(key: str, id_field: str = "id") -> dict[str, dict]:
    return {str(r[id_field]): r for r in read_jsonl(RAW / key / "items.jsonl")}


def select(ids: list[str], n: int | None, explicit: list[str] | None, what: str) -> tuple[list[str], str]:
    """Manifest order, first N, or explicit ids (in the order given). Returns (ids, description)."""
    if explicit:
        known = set(ids)
        bad = [i for i in explicit if i not in known]
        if bad:
            raise GenError(f"{what}: unknown item ids {bad[:5]}")
        return list(explicit), f"explicit ids ({len(explicit)})"
    if n is not None:
        if n < 1:
            raise GenError("--items must be >= 1")
        return ids[:n], f"first {min(n, len(ids))} of {len(ids)} in manifest order"
    return ids, f"all {len(ids)} in manifest order"


#: Set from --no-system (main()); the d1-pilot preset never sends one.
USE_SYSTEM = True


def llm_payload(max_new: int, system: bool = True) -> dict:
    return {**({"system": SYSTEM_PROMPT} if system and USE_SYSTEM else {}), "maxNewTokens": max_new}


def gsm8k_prompt(question: str) -> str:
    return f"{question}\n\n{GSM8K_INSTRUCTION}"


# ---------------------------------------------------------------------------------------------------------------------
# BFCL tools -> JSON schema
# ---------------------------------------------------------------------------------------------------------------------

#: BFCL (gorilla) type names -> JSON Schema, as upstream's GORILLA_TO_OPENAPI does for its FC handlers.
BFCL_TYPES = {"dict": "object", "float": "number", "tuple": "array", "list": "array", "any": "string", "bool": "boolean",
              "double": "number", "long": "integer", "short": "integer", "byte": "integer", "char": "string"}


def bfcl_schema(s: Any) -> Any:
    if isinstance(s, list):
        return [bfcl_schema(x) for x in s]
    if not isinstance(s, dict):
        return s
    out: dict[str, Any] = {}
    for k, v in s.items():
        if k == "type" and isinstance(v, str):
            out[k] = BFCL_TYPES.get(v, v)
        elif k == "properties" and isinstance(v, dict):
            out[k] = {pk: bfcl_schema(pv) for pk, pv in v.items()}
        elif k in ("items", "additionalProperties"):
            out[k] = bfcl_schema(v)
        else:
            out[k] = v
    return out


def bfcl_tools(functions: list[dict]) -> list[dict]:
    """BFCL `function` list -> [{name, description, parameters}] (names unchanged: `math.factorial` stays dotted)."""
    return [{"name": f["name"], "description": f.get("description", ""), "parameters": bfcl_schema(f.get("parameters", {}))}
            for f in functions]


# ---------------------------------------------------------------------------------------------------------------------
# per-task input builders: (inputs, datasetKey, selection description)
# ---------------------------------------------------------------------------------------------------------------------

def inp(key: str, item_id: str, **fields: Any) -> dict:
    d: dict[str, Any] = {"id": f"{key}:{item_id}", "dataset": key}
    d.update({k: v for k, v in fields.items() if v is not None})
    return d


def build_gsm8k(a) -> tuple[list[dict], str, str]:
    raw = raw_by_id("gsm8k")
    ids, sel = select([i["id"] for i in manifest_items("gsm8k")], a.items, a.item_ids, "gsm8k")
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    return [inp("gsm8k", i, text=gsm8k_prompt(raw[i]["question"]), payload=llm_payload(mx)) for i in ids], "gsm8k", sel


def build_ifeval(a):
    raw = raw_by_id("ifeval", "key")
    ids, sel = select([str(i["id"]) for i in manifest_items("ifeval")], a.items, a.item_ids, "ifeval")
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    return [inp("ifeval", i, text=raw[i]["prompt"], payload=llm_payload(mx)) for i in ids], "ifeval", sel


def build_chat(a):
    raw = raw_by_id("chat-latency")
    ids, sel = select([i["id"] for i in manifest_items("chat-latency")], a.items, a.item_ids, "chat-latency")
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    return [inp("chat-latency", i, text=raw[i]["prompt"], payload=llm_payload(mx)) for i in ids], "chat-latency", sel


def build_bfcl(a):
    raw = raw_by_id("bfcl")
    ids, sel = select([i["id"] for i in manifest_items("bfcl")], a.items, a.item_ids, "bfcl")
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    out = []
    for i in ids:
        r = raw[i]
        turn = r["question"][0]
        user = "\n".join(m["content"] for m in turn if m.get("role") == "user")
        out.append(inp("bfcl", i, text=user, payload={"tools": bfcl_tools(r["function"]), "maxNewTokens": mx}))
    return out, "bfcl", sel


def build_structured(a):
    key = "structured-output"
    man = load_json(STRUCTURED / "manifest.json")
    template = man["prompt_template"]
    items = read_jsonl(STRUCTURED / "items.jsonl")
    by_id = {r["id"]: r for r in items}
    ids, sel = select([r["id"] for r in items], a.items, a.item_ids, key)
    schemas: dict[str, dict] = {}
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    out = []
    for i in ids:
        r = by_id[i]
        if r["schema"] not in schemas:
            schemas[r["schema"]] = load_json(STRUCTURED / "schemas" / f"{r['schema']}.schema.json")
        text = template.replace("{type}", r["type"]).replace("{text}", r["text"])
        out.append(inp(key, i, text=text, payload={"schema": schemas[r["schema"]], "maxNewTokens": mx}))
    return out, key, sel


def _media_inputs(key: str, a, id_of=lambda it: str(it["id"]), filt=None, text_of=None, payload_of=None):
    items = [it for it in manifest_items(key) if filt is None or filt(it)]
    by_id = {id_of(it): it for it in items}
    ids, sel = select(list(by_id), a.items, a.item_ids, key)
    out = []
    for i in ids:
        it = by_id[i]
        out.append(inp(key, i, uri=datafiles.device_path(it["path"]),
                       text=text_of(it) if text_of else None, payload=payload_of(it) if payload_of else None))
    return out, sel


def build_stt(a, default_dataset="librispeech"):
    key = a.dataset or default_dataset
    if key not in ("librispeech", "fleurs", "librispeech-longform"):
        raise GenError(f"stt --dataset must be librispeech | fleurs | librispeech-longform, got {key}")
    filt = (lambda it: it.get("split") == a.split) if a.split else None
    out, sel = _media_inputs(key, a, filt=filt)
    return out, key, sel + (f", split {a.split}" if a.split else "")


def build_stt_live(a):
    return build_stt(a, "librispeech-longform")


def build_tts(a):
    raw = raw_by_id("ljspeech-text")
    ids, sel = select([i["id"] for i in manifest_items("ljspeech-text")], a.items, a.item_ids, "ljspeech-text")
    return [inp("ljspeech-text", i, text=raw[i]["text"]) for i in ids], "ljspeech-text", sel


def scifact_doc_text(r: dict) -> str:
    return (r["title"] + " " + " ".join(r["abstract"]))[:SCIFACT_DOC_CHARS]


def build_embed(a):
    raw = raw_by_id("scifact")
    man = manifest_items("scifact")
    parts = {"corpus": [i["id"] for i in man if i["id"].startswith("doc-")],
             "claims": [i["id"] for i in man if i["id"].startswith("claim-")]}
    part_arg = a.part or "both"
    which = ["corpus", "claims"] if part_arg == "both" else [part_arg]
    batch = a.batch or 32
    if batch not in (1, 32):
        raise GenError("embed --batch must be 1 or 32")
    out, sels = [], []
    for part in which:
        if a.item_ids:
            ids = [i for i in a.item_ids if i in set(parts[part])]
            if part_arg != "both" and len(ids) != len(a.item_ids):
                raise GenError(f"embed --part {part}: ids not in that part: {[i for i in a.item_ids if i not in ids][:5]}")
            sel = f"explicit ids ({len(ids)})"
        else:
            ids, sel = select(parts[part], a.items, None, f"scifact {part}")
        sels.append(f"{part}: {sel}")
        texts = [scifact_doc_text(raw[i]) if part == "corpus" else raw[i]["claim"] for i in ids]
        if batch == 1:
            for i, t in zip(ids, texts):
                out.append(inp("scifact", i, text=t, payload={"texts": [t], "ids": [i]}))
        else:
            for n, k in enumerate(range(0, len(ids), batch)):
                out.append(inp("scifact", f"batch-{part}-{n}", payload={"texts": texts[k:k + batch], "ids": ids[k:k + batch]}))
    return out, "scifact", "; ".join(sels) + f"; batch {batch}; corpus text = title + ' ' + abstract cut to {SCIFACT_DOC_CHARS} chars"


def build_vlm(a):
    raw = raw_by_id("textvqa")
    mx = a.max_new_tokens or LLM_MAX_NEW_TOKENS
    out, sel = _media_inputs("textvqa", a, text_of=lambda it: f"{raw[str(it['id'])]['question']}\n{TEXTVQA_INSTRUCTION}",
                             payload_of=lambda it: {"maxNewTokens": mx})
    return out, "textvqa", sel


def build_detection(a):
    out, sel = _media_inputs("coco", a)
    return out, "coco", sel


def build_faces(a):
    out, sel = _media_inputs("openimages-faces", a)
    return out, "openimages-faces", sel


def build_ocr(a):
    key = a.dataset or "textocr"
    if key not in ("textocr", "doclaynet"):
        raise GenError(f"ocr --dataset must be textocr | doclaynet, got {key}")
    out, sel = _media_inputs(key, a)
    return out, key, sel


def build_classification(a):
    out, sel = _media_inputs("objectnet", a)
    return out, "objectnet", sel


def engine_prompt(target_tokens: int, cpt: float) -> tuple[str, int]:
    """Deterministic prompt of ~target_tokens (estimated as ceil(chars / cpt)): the chat-latency prompts, then the
    IFEval prompts, both in manifest order, as a numbered list between a fixed header and a fixed instruction that asks
    for a long essay (so generation reliably runs past 256 tokens). Whole list entries are added while that brings the
    estimate closer to the target. Returns (prompt, estimated tokens)."""
    chat = raw_by_id("chat-latency")
    ife = raw_by_id("ifeval", "key")
    pool = [chat[i["id"]]["prompt"] for i in manifest_items("chat-latency")] + \
           [ife[str(i["id"])]["prompt"] for i in manifest_items("ifeval")]
    pool = [" ".join(p.split()) for p in pool]
    header = "Below is a numbered list of user requests.\n\n"
    footer = ("\n\nWrite a long, detailed essay that discusses every request in the list above, one paragraph per "
              "request, in order. Write at least 600 words and do not stop early.")
    est = lambda s: math.ceil(len(s) / cpt)  # noqa: E731
    lines: list[str] = []
    best = header + footer
    for k, p in enumerate(pool):
        cand_lines = lines + [f"{k + 1}. {p}"]
        cand = header + "\n".join(cand_lines) + footer
        if abs(est(cand) - target_tokens) <= abs(est(best) - target_tokens):
            lines, best = cand_lines, cand
        if est(cand) >= target_tokens:
            break
    else:
        raise GenError(f"engine prompt pool too small for {target_tokens} tokens")
    return best, est(best)


def build_engine(a):
    cpt = a.chars_per_token or CHARS_PER_TOKEN
    mx = a.max_new_tokens or ENGINE_MAX_NEW_TOKENS
    out, notes = [], []
    for n in ENGINE_LENGTHS:
        text, e = engine_prompt(n, cpt)
        # No system prompt here: "Answer concisely" would work against the 256-token generation.
        out.append(inp("engine", f"prompt-{n}", text=text, payload=llm_payload(mx, system=False)))
        notes.append(f"prompt-{n} ~{e} tokens ({len(text)} chars)")
    return out, "engine", f"{', '.join(notes)} at {cpt} chars/token; maxNewTokens {mx}"


BUILDERS = {"gsm8k": build_gsm8k, "ifeval": build_ifeval, "chat-latency": build_chat, "bfcl": build_bfcl,
            "structured": build_structured, "stt": build_stt, "stt-live": build_stt_live, "tts": build_tts,
            "embed": build_embed, "vlm": build_vlm, "detection": build_detection, "faces": build_faces,
            "ocr": build_ocr, "classification": build_classification, "engine": build_engine}


# ---------------------------------------------------------------------------------------------------------------------
# presets
# ---------------------------------------------------------------------------------------------------------------------

QWEN_RNE = "qwen3-1.7b-rne-xnnpack-8da4w"
QWEN_GGUF = "qwen3-1.7b-gguf-q4_0"
QWEN_LITERT = "qwen3-1.7b-litertlm-wi4b32-rt018"


def preset_d1_pilot(a) -> dict:
    """D1 pilot (plan section 5 step 5): Qwen3 1.7B engine pair on one platform."""
    if a.platform not in ("ios", "android"):
        raise GenError("--preset d1-pilot needs --platform ios|android")
    gpu = "metal" if a.platform == "ios" else "opencl"
    steps = [
        {"adapterId": "react-native-executorch/llm", "modelId": QWEN_RNE},
        {"adapterId": "llama.rn/llm", "modelId": QWEN_GGUF, "backend": "cpu"},
        {"adapterId": "llama.rn/llm", "modelId": QWEN_GGUF, "backend": gpu},
        {"adapterId": "react-native-litert-lm/llm", "modelId": QWEN_LITERT, "backend": "cpu"},
        {"adapterId": "react-native-litert-lm/llm", "modelId": QWEN_LITERT, "backend": "gpu"},
    ]
    mx = a.max_new_tokens or 256
    chat = raw_by_id("chat-latency")
    gsm = raw_by_id("gsm8k")
    # No system prompt: the RNE and LiteRT-LM llm adapters ignore payload.system (2026-11-10), so sending one would give
    # llama.rn a different input than the other two engines.
    inputs = [inp("chat-latency", c, text=chat[c]["prompt"], payload=llm_payload(mx, system=False)) for c in ("chat-01", "chat-02", "chat-03")]
    inputs.append(inp("gsm8k", "test-0037", text=gsm8k_prompt(gsm["test-0037"]["question"]), payload=llm_payload(mx, system=False)))
    return {"task": "d1-pilot", "steps": steps, "inputs": inputs, "datasetKey": "chat-latency+gsm8k",
            "selection": f"chat-01..03 + gsm8k test-0037, maxNewTokens {mx}, no system prompt, platform {a.platform} (GPU backend {gpu})",
            "prefix": f"measure-{dt.date.today().isoformat()}-d1-pilot-{a.platform}"}


# ---------------------------------------------------------------------------------------------------------------------
# plan assembly
# ---------------------------------------------------------------------------------------------------------------------

def parse_step(s: str) -> dict:
    kv = dict(x.split("=", 1) for x in s.split(","))
    if "adapter" not in kv or "model" not in kv:
        raise GenError(f"--steps {s!r}: needs adapter=<id>,model=<id>[,backend=<b>]")
    st: dict[str, Any] = {"adapterId": kv["adapter"], "modelId": kv["model"]}
    if kv.get("backend"):
        st["backend"] = kv["backend"]
    return st


def clean_step(s: dict) -> dict:
    st: dict[str, Any] = {"adapterId": s["adapterId"], "modelId": s["modelId"]}
    for k in ("backend", "loadOpts", "runOpts"):
        if s.get(k) is not None:
            st[k] = s[k]
    return st


def plan_id(prefix: str, suffix: str = "") -> str:
    return f"{prefix}{suffix}-{dt.datetime.now().strftime('%H%M%S')}"


def node_bin() -> str | None:
    try:
        nb = load_json(DEVICES_JSON).get("metro", {}).get("nodeBin", "")
    except Exception:
        nb = ""
    cand = Path(nb).expanduser() / "node" if nb else None
    if cand and cand.exists():
        return str(cand)
    return shutil.which("node")


def validate(paths: list[Path]) -> None:
    node = node_bin()
    if not node:
        print("warning: node not found, plans not schema-validated", file=sys.stderr)
        return
    cp = subprocess.run([node, str(VALIDATE_JS), "runplan", *map(str, paths)], capture_output=True, text=True, timeout=300)
    if cp.returncode != 0 or "FAIL" in cp.stdout:
        raise GenError(f"schema validation failed:\n{cp.stdout}{cp.stderr}")


def merged_args(a) -> argparse.Namespace:
    """--spec values fill every option the command line left unset."""
    if not a.spec:
        return a
    spec = load_json(Path(a.spec))
    m = {"task": "task", "prefix": "prefix", "items": "items", "itemIds": "item_ids", "dataset": "dataset",
         "split": "split", "batch": "batch", "part": "part", "platform": "platform", "preset": "preset",
         "maxNewTokens": "max_new_tokens", "description": "description", "out": "out"}
    for sk, ak in m.items():
        if sk in spec and getattr(a, ak) in (None, []):
            setattr(a, ak, spec[sk])
    a.spec_steps = [clean_step(s) for s in spec.get("steps", [])]
    a.spec_settings = spec.get("settings") or {}
    return a


def settings_of(a) -> dict:
    s = dict(DEFAULT_SETTINGS)
    s.update(getattr(a, "spec_settings", {}) or {})
    for k, ak in (("warmups", "warmups"), ("repeats", "repeats"), ("cooldownMs", "cooldown_ms")):
        if getattr(a, ak) is not None:
            s[k] = getattr(a, ak)
    if a.interleave is not None:
        s["interleave"] = a.interleave == "yes"
    if a.measure_memory is not None:
        s["measureMemory"] = a.measure_memory == "yes"
    if a.stop_on_error:
        s["stopOnError"] = True
    return s


def generate(a) -> list[Path]:
    a = merged_args(a)
    if a.preset:
        if a.preset != "d1-pilot":
            raise GenError(f"unknown preset {a.preset}")
        pre = preset_d1_pilot(a)
        steps, inputs, key, sel, task = pre["steps"], pre["inputs"], pre["datasetKey"], pre["selection"], pre["task"]
        prefix = a.prefix or pre["prefix"]
    else:
        task = a.task
        if task not in BUILDERS:
            raise GenError(f"task must be one of {', '.join(TASKS)} (or --preset)")
        steps = [parse_step(s) for s in (a.steps or [])] + list(getattr(a, "spec_steps", []) or [])
        if not steps:
            raise GenError("no steps: give --steps adapter=<id>,model=<id>[,backend=<b>] or --spec")
        inputs, key, sel = BUILDERS[task](a)
        if not inputs:
            raise GenError("no inputs selected")
        prefix = a.prefix or f"measure-{dt.date.today().isoformat()}-{task}"
    # dataset files (uri / payload.image) must exist locally; audio is staged to PCM16 now unless --no-stage
    rels = datafiles.plan_data_paths({"steps": [{"inputs": inputs}]})
    if rels and a.no_stage:
        _check_present(rels)
    elif rels:
        datafiles.local_files(rels, do_stage=True)
    settings = settings_of(a)
    groups: list[tuple[str, list[dict]]] = []
    own = [s for s in steps if s["adapterId"] in OWN_PLAN_ADAPTERS]
    rest = [s for s in steps if s["adapterId"] not in OWN_PLAN_ADAPTERS]
    if rest:
        groups.append(("", rest))
    for k, s in enumerate(own):
        groups.append(("" if not rest and len(own) == 1 else f"-litert-vlm{k if len(own) > 1 else ''}", [s]))
    out_dir = Path(a.out) if a.out else Path("/tmp/genplan-plans")
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for suffix, gsteps in groups:
        pid = plan_id(prefix, suffix)
        desc = (a.description or f"D0 genplan task={task} dataset={key}") + \
               f" | selection: {sel} | {len(inputs)} inputs x {len(gsteps)} steps" + \
               (f" | system prompt: {SYSTEM_PROMPT!r}" if any(isinstance(i.get('payload'), dict) and 'system' in i['payload'] for i in inputs) else "")
        plan = {"schemaVersion": "1.0.0", "planId": pid, "mode": "measure", "description": desc,
                "createdAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
                "settings": settings, "steps": [{**s, "inputs": inputs} for s in gsteps]}
        p = out_dir / f"{pid}.json"
        p.write_text(json.dumps(plan, indent=1, ensure_ascii=False) + "\n")
        written.append(p)
    if not a.no_validate:
        validate(written)
    return written


def _check_present(rels: list[str]) -> None:
    missing = []
    for r in rels:
        sub = r[len(datafiles.DEVICE_PREFIX):]
        if not ((datafiles.STAGED / sub).is_file() or (datafiles.RAW / sub).is_file()
                or (sub.endswith(".wav") and (datafiles.RAW / (sub[:-4] + ".flac")).is_file())
                or (sub.endswith(".jpg") and (datafiles.RAW / (sub[:-4] + ".png")).is_file())):
            missing.append(r)
    if missing:
        raise GenError(f"{len(missing)} dataset files missing locally, e.g. {missing[:3]}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="genplan.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("task", nargs="?", help=" | ".join(TASKS))
    ap.add_argument("--steps", nargs="+", default=[], help="adapter=<id>,model=<id>[,backend=<b>] (one per step)")
    ap.add_argument("--spec", help="JSON: {task?, prefix?, settings?, steps: [{adapterId, modelId, backend?, loadOpts?, runOpts?}], items?, itemIds?, ...}")
    ap.add_argument("--preset", choices=PRESETS)
    ap.add_argument("--platform", choices=["ios", "android"], help="for presets")
    ap.add_argument("--items", type=int, help="first N items in manifest order (embed: per part)")
    ap.add_argument("--item-ids", nargs="+", default=[], help="explicit item ids (as in the manifest, without the dataset prefix)")
    ap.add_argument("--dataset", help="stt: librispeech | fleurs | librispeech-longform; ocr: textocr | doclaynet")
    ap.add_argument("--split", help="stt: test-clean | test-other (librispeech, long-form)")
    ap.add_argument("--batch", type=int, choices=[1, 32], help="embed batch size (default 32)")
    ap.add_argument("--part", choices=["corpus", "claims", "both"], help="embed: SciFact part (default both)")
    ap.add_argument("--max-new-tokens", type=int, help="override payload.maxNewTokens")
    ap.add_argument("--chars-per-token", type=float, help=f"engine prompt sizing (default {CHARS_PER_TOKEN})")
    ap.add_argument("--warmups", type=int)
    ap.add_argument("--repeats", type=int)
    ap.add_argument("--interleave", choices=["yes", "no"])
    ap.add_argument("--measure-memory", choices=["yes", "no"])
    ap.add_argument("--stop-on-error", action="store_true")
    ap.add_argument("--cooldown-ms", type=int)
    ap.add_argument("--prefix", help="planId prefix (default measure-<date>-<task>); -HHMMSS is appended")
    ap.add_argument("--description")
    ap.add_argument("--out", help="output dir (default /tmp/genplan-plans)")
    ap.add_argument("--no-stage", action="store_true", help="do not decode audio to staged PCM16 WAVs (fail if missing)")
    ap.add_argument("--no-validate", action="store_true", help="skip node packages/schema/validate.js")
    ap.add_argument("--no-system", action="store_true", help="omit payload.system from gsm8k / ifeval / chat-latency inputs")
    a = ap.parse_args(argv)
    global USE_SYSTEM
    USE_SYSTEM = not a.no_system
    a.spec_steps, a.spec_settings = [], {}
    if not a.item_ids:
        a.item_ids = None
    try:
        for p in generate(a):
            print(p)
    except (GenError, datafiles.DataFileError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
