"""C2 structured-output dataset check (and manifest writer).

Run:  .venv/bin/python -I validate.py                 # checks items.jsonl + schemas, compares with manifest.json
      .venv/bin/python -I validate.py --write-manifest  # rewrites manifest.json (do this on purpose only)
Exit code 1 on any error. Needs only stdlib + jsonschema (requirements.txt).
"""
import datetime
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

from jsonschema import Draft202012Validator, Draft4Validator

HERE = Path(__file__).resolve().parent
TYPES = {"receipt": 33, "contact": 33, "event": 34}
SCHEMA_FILES = {t: f"schemas/{t}.schema.json" for t in TYPES}
# Keyword subset every tool under test accepts (see bench/docs/data/C2-log.md, "Schema subset").
ALLOWED_KEYWORDS = {"type", "description", "properties", "required", "additionalProperties", "items", "enum"}
ALLOWED_TYPES = {"object", "array", "string", "number", "integer", "boolean"}
ITEM_KEYS = {"id", "type", "schema", "text", "gold", "trap"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
MAX_DIR_BYTES = 200_000

errors: list[str] = []
warnings: list[str] = []


def err(msg: str) -> None:
    errors.append(msg)


def canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def check_schema_subset(node, path: str) -> None:
    if not isinstance(node, dict):
        err(f"{path}: schema node is not an object")
        return
    extra = set(node) - ALLOWED_KEYWORDS
    if extra:
        err(f"{path}: keywords outside the subset: {sorted(extra)}")
    t = node.get("type")
    if not isinstance(t, str) or t not in ALLOWED_TYPES:
        err(f"{path}: type must be one string of {sorted(ALLOWED_TYPES)} (got {t!r})")
    if "enum" in node and (t != "string" or not node["enum"] or not all(isinstance(v, str) for v in node["enum"])):
        err(f"{path}: enum only as a non-empty list of strings on type string")
    if t == "object":
        props = node.get("properties") or {}
        if not props:
            err(f"{path}: object without properties")
        if node.get("additionalProperties") is not False:
            err(f"{path}: object must have additionalProperties: false")
        if sorted(node.get("required", [])) != sorted(props):
            err(f"{path}: required must list every property")
        for k, v in props.items():
            check_schema_subset(v, f"{path}.{k}")
    elif t == "array":
        if "items" not in node:
            err(f"{path}: array without items")
        else:
            check_schema_subset(node["items"], f"{path}[]")
    elif "properties" in node or "items" in node or "required" in node or "additionalProperties" in node:
        err(f"{path}: object/array keywords on type {t}")


def walk_values(schema, value, path: str):
    """Yield (path, schema-node, value) for every leaf, to run format checks on gold values."""
    t = schema["type"]
    if t == "object":
        for k, sub in schema["properties"].items():
            yield from walk_values(sub, value[k], f"{path}.{k}")
    elif t == "array":
        for i, v in enumerate(value):
            yield from walk_values(schema["items"], v, f"{path}[{i}]")
    else:
        yield path, t, value


def check_formats(item_id: str, typ: str, gold: dict, schema: dict) -> None:
    for path, t, v in walk_values(schema, gold, "$"):
        leaf = path.rsplit(".", 1)[-1]
        if t == "string":
            if v != v.strip() or "  " in v:
                err(f"{item_id} {path}: untrimmed or double-spaced string {v!r}")
            if leaf == "date":
                try:
                    if not DATE_RE.match(v):
                        raise ValueError
                    datetime.date.fromisoformat(v)
                except ValueError:
                    err(f"{item_id} {path}: not a YYYY-MM-DD date: {v!r}")
            if leaf in ("time", "start_time", "end_time") and v != "" and not TIME_RE.match(v):
                err(f"{item_id} {path}: not HH:MM: {v!r}")
        if t == "number" and abs(round(v, 2) - v) > 1e-9:
            err(f"{item_id} {path}: more than 2 decimals: {v!r}")
    if typ == "receipt":
        s = round(sum(i["price"] for i in gold["items"]), 2)
        if abs(s - gold["total"]) > 0.005:
            warnings.append(f"{item_id}: items sum {s} != total {gold['total']} (expected only for trap/tax/tip receipts)")
        if not gold["items"]:
            err(f"{item_id}: receipt without items")
        if gold["date"] == "":
            err(f"{item_id}: receipt without date")
    if typ == "contact" and not gold["name"]:
        err(f"{item_id}: contact without name")
    if typ == "event" and (not gold["title"] or not gold["date"]):
        err(f"{item_id}: event without title or date")


def main() -> int:
    write = "--write-manifest" in sys.argv[1:]
    schemas, schema_meta = {}, {}
    for t, rel in SCHEMA_FILES.items():
        raw = (HERE / rel).read_bytes()
        s = json.loads(raw)
        Draft202012Validator.check_schema(s)
        Draft4Validator.check_schema(s)  # the app re-validates with the npm `jsonschema` package (draft-04 era)
        check_schema_subset(s, t)
        schemas[t] = s
        schema_meta[t] = {"path": rel, "sha256": sha256(raw), "bytes": len(raw)}

    lines = (HERE / "items.jsonl").read_text(encoding="utf-8").splitlines()
    items, manifest_items = [], []
    for n, line in enumerate(lines, 1):
        rec = json.loads(line)
        if line != canonical(rec).decode("utf-8"):
            err(f"line {n}: not canonical JSON (sort_keys, compact separators, ensure_ascii=False)")
        if set(rec) != ITEM_KEYS:
            err(f"line {n}: keys {sorted(rec)} != {sorted(ITEM_KEYS)}")
            continue
        items.append(rec)
        manifest_items.append({"id": rec["id"], "type": rec["type"], "trap": bool(rec["trap"]),
                               "sha256": sha256(canonical(rec)), "bytes": len(canonical(rec)),
                               "gold_bytes": len(canonical(rec["gold"]))})

    ids = [r["id"] for r in items]
    for i, c in Counter(ids).items():
        if c > 1:
            err(f"duplicate id {i}")
    texts = Counter(" ".join(r["text"].split()).casefold() for r in items)
    for t, c in texts.items():
        if c > 1:
            err(f"duplicate text: {t[:60]!r}")
    counts = Counter(r["type"] for r in items)
    for t, want in TYPES.items():
        if counts.get(t, 0) != want:
            err(f"type {t}: {counts.get(t, 0)} items, expected {want}")
        expect_ids = [f"so-{t}-{k:03d}" for k in range(1, want + 1)]
        if [r["id"] for r in items if r["type"] == t] != expect_ids:
            err(f"type {t}: ids not consecutive so-{t}-001..{want:03d}")

    for r in items:
        if r["schema"] != r["type"] or r["type"] not in schemas:
            err(f"{r['id']}: schema {r['schema']!r} does not match type {r['type']!r}")
            continue
        if not r["text"].strip():
            err(f"{r['id']}: empty text")
        sch = schemas[r["type"]]
        for e in Draft202012Validator(sch).iter_errors(r["gold"]):
            err(f"{r['id']}: gold invalid (2020-12): {e.message} at {list(e.absolute_path)}")
        for e in Draft4Validator(sch).iter_errors(r["gold"]):
            err(f"{r['id']}: gold invalid (draft-04): {e.message} at {list(e.absolute_path)}")
        if not errors:
            check_formats(r["id"], r["type"], r["gold"], sch)

    traps = Counter(r["type"] for r in items if r["trap"])
    manifest = {
        "dataset": "structured-output",
        "name": "RNE benchmark structured-output cases (receipts, contacts, events)",
        "manifest_version": 1,
        "created": "2026-11-10",
        "licence": {"spdx": "CC-BY-4.0", "url": "https://creativecommons.org/licenses/by/4.0/"},
        "attribution": "Software Mansion, 2026. Own data: every name, company, address, phone number and email is fictional.",
        "source": "hand-written for the benchmark (work item C2); not derived from any public dataset",
        "hashing": "Files: sha256 of file bytes. Items: sha256 of canonical_json(record) (json.dumps sort_keys=True, separators=(',',':'), ensure_ascii=False, UTF-8); each record is one line of items.jsonl, byte-identical to its canonical form.",
        "scoring": "README.md (scoring contract for bench/tools/scoring)",
        "prompt_template": "Extract the {type} from the text below as JSON.\n\nText:\n{text}",
        "counts": {"total": len(items), **{t: counts.get(t, 0) for t in TYPES}, "trap": sum(traps.values()),
                   "trap_by_type": {t: traps.get(t, 0) for t in TYPES}},
        "schemas": schema_meta,
        "files": {"items.jsonl": {"sha256": sha256((HERE / "items.jsonl").read_bytes()),
                                  "bytes": (HERE / "items.jsonl").stat().st_size}},
        "items": manifest_items,
    }

    mpath = HERE / "manifest.json"
    if write and not errors:
        mpath.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print("manifest.json written")
    elif mpath.exists():
        old = json.loads(mpath.read_text(encoding="utf-8"))
        for k in ("schemas", "files", "items", "counts", "prompt_template"):
            if old.get(k) != manifest[k]:
                err(f"manifest.json: '{k}' differs from the current files (rerun with --write-manifest on purpose)")
    else:
        warnings.append("manifest.json missing (run with --write-manifest)")

    size = sum(p.stat().st_size for p in HERE.rglob("*") if p.is_file() and ".venv" not in p.parts and "__pycache__" not in p.parts)
    if size > MAX_DIR_BYTES:
        err(f"directory is {size} bytes, limit {MAX_DIR_BYTES}")

    gold_bytes = [m["gold_bytes"] for m in manifest_items]
    print(f"items: {len(items)}  " + "  ".join(f"{t}: {counts.get(t, 0)}" for t in TYPES))
    print(f"trap items: {sum(traps.values())} ({', '.join(f'{t} {traps.get(t, 0)}' for t in TYPES)})")
    print(f"unique ids: {len(set(ids))}  unique texts: {len(texts)}")
    print(f"gold JSON bytes: min {min(gold_bytes)}  max {max(gold_bytes)}  mean {sum(gold_bytes) / len(gold_bytes):.0f}")
    for t, m in schema_meta.items():
        print(f"schema {m['path']}: {m['bytes']} bytes sha256 {m['sha256'][:16]}")
    print(f"directory size (without .venv): {size} bytes")
    for w in warnings:
        print("WARN", w)
    for e in errors:
        print("ERROR", e)
    print("OK" if not errors else f"FAILED ({len(errors)} errors)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
