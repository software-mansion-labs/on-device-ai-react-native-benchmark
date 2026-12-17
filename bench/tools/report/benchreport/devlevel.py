"""Developer level (plan section 4): load bench/data/developer-level/<tool>.<platform>.json, validate, render."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .load import REPORT_DIR

SCHEMA_PATH = REPORT_DIR / "developer-level.schema.json"

DEV_TIME_CAVEAT = ("Indicative development time is **orientation only** (plan 4.3): one developer, one pass per tool, "
                   "AI assistant allowed and used the same way for every tool, cap 4 h per feature per platform. "
                   "The time depends more on the assistant than on the tool; the readiness metrics (4.1) carry the "
                   "conclusion.")

READINESS_ROWS = [
    ("readyModels", "Ready models (catalogue count per family)"),
    ("readyModelsCommercial", "Ready models, commercial licence"),
    ("bringYourOwnModel", "Bring your own model"),
    ("conversionEffort", "Conversion effort (reference model per family)"),
    ("featuresOutOfTheBox", "Features out of the box"),
    ("backendsReady", "Backends ready after install"),
    ("installSteps", "Install steps (total / outside app code)"),
    ("expoCompatibility", "Expo compatibility"),
    ("exampleAppRuns", "Example app runs at pinned version"),
    ("modelManagement", "Model management"),
    ("buildTimeClean", "Clean build time (s)"),
    ("appSizeDelta", "App size delta (MB)"),
    ("platformParity", "Platform parity"),
    ("maintenance", "Maintenance"),
    ("licenceClarity", "Licence clarity"),
]
RUBRIC_ROWS = [("docs", "Docs"), ("types", "Types"), ("errors", "Errors"), ("apiShape", "API shape")]
FEATURE_ROWS = [("llmChatStreaming", "(a) LLM chat, streamed"), ("sttFromFile", "(b) STT from file"),
                ("visionFromPhoto", "(c) Vision from photo")]


# ---------------------------------------------------------------------------------------- minimal JSON Schema check

def validate(doc: Any, schema: dict, root: dict | None = None, path: str = "$") -> list[str]:
    """Subset of JSON Schema 2020-12 used by developer-level.schema.json: $ref (with sibling keywords), type,
    const, enum, required, properties, additionalProperties, items, minimum, maximum, minLength."""
    root = root or schema
    errs: list[str] = []
    if "$ref" in schema:
        ref = schema["$ref"]
        node = root
        for part in ref.lstrip("#/").split("/"):
            node = node[part]
        errs += validate(doc, node, root, path)
    types = schema.get("type")
    if types is not None:
        types = [types] if isinstance(types, str) else types
        ok = any(_is_type(doc, t) for t in types)
        if not ok:
            return errs + [f"{path}: expected {types}, got {type(doc).__name__}"]
    if "const" in schema and doc != schema["const"]:
        errs.append(f"{path}: must be {schema['const']!r}")
    if "enum" in schema and doc not in schema["enum"]:
        errs.append(f"{path}: {doc!r} not in {schema['enum']}")
    if isinstance(doc, (int, float)) and not isinstance(doc, bool):
        if "minimum" in schema and doc < schema["minimum"]:
            errs.append(f"{path}: {doc} < {schema['minimum']}")
        if "maximum" in schema and doc > schema["maximum"]:
            errs.append(f"{path}: {doc} > {schema['maximum']}")
    if isinstance(doc, str) and "minLength" in schema and len(doc) < schema["minLength"]:
        errs.append(f"{path}: shorter than {schema['minLength']}")
    if isinstance(doc, dict):
        for k in schema.get("required", []):
            if k not in doc:
                errs.append(f"{path}: missing required {k!r}")
        props = schema.get("properties", {})
        for k, v in doc.items():
            if k in props:
                errs += validate(v, props[k], root, f"{path}.{k}")
            elif "additionalProperties" in schema:
                ap = schema["additionalProperties"]
                if ap is False:
                    errs.append(f"{path}: unexpected property {k!r}")
                elif isinstance(ap, dict):
                    errs += validate(v, ap, root, f"{path}.{k}")
    if isinstance(doc, list) and isinstance(schema.get("items"), dict):
        for i, v in enumerate(doc):
            errs += validate(v, schema["items"], root, f"{path}[{i}]")
    return errs


def _is_type(v: Any, t: str) -> bool:
    return {"object": isinstance(v, dict), "array": isinstance(v, list), "string": isinstance(v, str),
            "boolean": isinstance(v, bool), "null": v is None,
            "integer": isinstance(v, int) and not isinstance(v, bool),
            "number": isinstance(v, (int, float)) and not isinstance(v, bool)}.get(t, False)


def load_schema() -> dict:
    return json.loads(SCHEMA_PATH.read_text())


def load_dev_level(dir_: Path | None) -> tuple[list[dict], list[str]]:
    """Returns (valid docs, problems). Files starting with `_` (the template) are skipped."""
    docs, problems = [], []
    if not dir_ or not Path(dir_).is_dir():
        return docs, problems
    schema = load_schema()
    for p in sorted(Path(dir_).glob("*.json")):
        if p.name.startswith("_"):
            continue
        try:
            d = json.loads(p.read_text())
        except Exception as e:
            problems.append(f"{p.name}: unreadable ({e})")
            continue
        errs = validate(d, schema)
        exp = f"{str(d.get('tool')).replace('/', '__')}.{d.get('platform')}.json"  # scoped npm names: `/` -> `__`
        if p.name != exp:
            errs.append(f"file name should be {exp}")
        if errs:
            problems.append(f"{p.name}: " + "; ".join(errs[:5]))
            continue
        d["_file"] = p.name
        docs.append(d)
    return docs, problems


# ---------------------------------------------------------------------------------------- rendering

def _cell(v: Any) -> str:
    if v is None:
        return "unknown"
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, dict):
        parts = []
        for k, x in v.items():
            if isinstance(x, dict) and "count" in x:
                obs = x.get("observed") or []
                s = "?" if x.get("count") is None else str(x["count"])
                if obs:
                    s += f" (seen {len(obs)})"
                parts.append(f"{k} {s}")
            elif isinstance(x, dict):
                parts.append(f"{k}: " + ", ".join(f"{a}={_cell(b)}" for a, b in x.items() if b not in (None, [])))
            elif isinstance(x, list):
                parts.append(f"{k}: " + (", ".join(map(str, x)) or "none"))
            else:
                parts.append(f"{k}: {_cell(x)}")
        return "; ".join(parts) or "unknown"
    if isinstance(v, list):
        return ", ".join(map(str, v)) or "none"
    return str(v).replace("|", "/")


def _source_line(e: dict, link_base: str | None) -> str:
    """A source entry. With link_base (path from the output file to the repository root) repository paths become
    working relative links and paths under node_modules, which are not in the repository, plain text."""
    href = e["href"]
    if link_base is None or href.startswith(("http://", "https://")):
        return f"- [{e['label']}]({href})"
    if href.startswith("node_modules/"):
        return f"- {e['label']}: `{href}` (after `npm install`)"
    return f"- [{e['label']}]({link_base}{href})"


def render_platform(platform: str, docs: list[dict], link_base: str | None = None) -> str:
    docs = sorted([d for d in docs if d.get("platform") == platform], key=lambda d: d["tool"])
    lines = [f"# Developer level, {platform}", ""]
    if not docs:
        return "\n".join(lines + ["no developer-level data", ""])
    head = "| Metric | " + " | ".join(f"{d['tool']} {d.get('toolVersion') or ''}".strip() for d in docs) + " |"
    sep = "|---|" + "---|" * len(docs)
    lines += ["Plan 4.1 readiness metrics; `unknown` = not checked yet (never guessed). Snapshot: "
              + ", ".join(f"{d['tool']} {d.get('snapshotDate') or 'no date'}" for d in docs) + ".", "",
              head, sep]
    for key, label in READINESS_ROWS:
        lines.append(f"| {label} | " + " | ".join(_cell(d["readiness"][key].get("value")) for d in docs) + " |")
    lines += ["", "Plan 4.2 rubric, 0 / 1 / 2 (`unknown` = not scored).", "", head.replace("Metric", "Item"), sep]
    for key, label in RUBRIC_ROWS:
        lines.append(f"| {label} | " + " | ".join(_cell(d["rubric"][key].get("score")) for d in docs) + " |")
    lines += ["", "## Indicative development time (plan 4.3)", "", "> " + DEV_TIME_CAVEAT, "",
              head.replace("Metric", "Feature"), sep]
    for key, label in FEATURE_ROWS:
        cells = []
        for d in docs:
            f = d["devTime"]["features"][key]
            st = f.get("status") or "unknown"
            mins = f.get("minutes")
            cells.append(st + (f", {mins:g} min" if mins is not None else "") +
                         (f", {len(f.get('blockers') or [])} blocker(s)" if f.get("blockers") else ""))
        lines.append(f"| {label} | " + " | ".join(cells) + " |")
    lines.append("| Assistant | " + " | ".join(_cell(d["devTime"].get("assistant")) for d in docs) + " |")
    lines += ["", "## Notes and evidence", ""]
    for d in docs:
        lines.append(f"### {d['tool']} ({d['_file']})")
        for n in d.get("notes", []):
            lines.append(f"- {n}")
        for key, label in READINESS_ROWS:
            m = d["readiness"][key]
            if m.get("note") or m.get("evidence"):
                ev = "; ".join(m.get("evidence") or [])
                lines.append(f"- {label}: {m.get('note') or ''}{(' Evidence: ' + ev) if ev else ''}")
        for key, label in RUBRIC_ROWS:
            m = d["rubric"][key]
            if m.get("note") or m.get("evidence"):
                lines.append(f"- Rubric {label}: {m.get('note') or ''} {'; '.join(m.get('evidence') or [])}".rstrip())
        for e in d.get("evidence", []):
            lines.append(_source_line(e, link_base))
        lines.append("")
    return "\n".join(lines)
