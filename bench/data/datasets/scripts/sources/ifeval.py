import json
import os
from common import *

REV = "966cd89545d6b6acfd7638bc708b98261ca58e84"
URL = "https://huggingface.co/datasets/google/IFEval/resolve/%s/ifeval_input_data.jsonl" % REV
N = 100


def build():
    key = "ifeval"
    src = fetch_cached(URL, os.path.join(raw_dir(key, "source"), "ifeval_input_data.jsonl"))
    with open(os.path.join(RAW, src["path"]), encoding="utf-8") as f:
        rows = [json.loads(l) for l in f if l.strip()]
    by = {str(r["key"]): r for r in rows}
    ids = [str(r["key"]) for r in rows]
    chosen = select(ids, N)
    recs = [by[i] for i in chosen]
    items = [text_item(i, by[i], instruction_id_list=by[i]["instruction_id_list"]) for i in chosen]
    write_jsonl(os.path.join(raw_dir(key), "items.jsonl"), recs)
    return base_manifest(
        key, "IFEval",
        {"hf_repo": "google/IFEval", "revision": REV, "file": "ifeval_input_data.jsonl", "url": URL,
         "homepage": "https://github.com/google-research/google-research/tree/master/instruction_following_eval"},
        {"spdx": "Apache-2.0", "url": "https://huggingface.co/datasets/google/IFEval"},
        "IFEval, Zhou et al. 2023, 'Instruction-Following Evaluation for Large Language Models', Google, Apache-2.0.",
        "id = IFEval 'key' field. Seeded hash-rank sample of 100 from all %d prompts." % len(ids),
        len(ids), N, source_files=[src], items=items)
