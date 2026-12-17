import os
import pyarrow.parquet as pq
from common import *

REV = "740312add88f781978c0658806c59bc2815b9866"
URL = "https://huggingface.co/datasets/openai/gsm8k/resolve/%s/main/test-00000-of-00001.parquet" % REV
N = 100


def build():
    key = "gsm8k"
    src = fetch_cached(URL, os.path.join(raw_dir(key, "source"), "test-00000-of-00001.parquet"))
    rows = pq.read_table(os.path.join(RAW, src["path"])).to_pylist()
    ids = ["test-%04d" % i for i in range(len(rows))]
    chosen = select(ids, N)
    items, recs = [], []
    for cid in chosen:
        r = rows[int(cid.split("-")[1])]
        final = r["answer"].split("####")[-1].strip().replace(",", "")
        rec = {"id": cid, "question": r["question"], "answer": r["answer"], "final_answer": final}
        recs.append(rec)
        items.append(text_item(cid, rec, row_index=int(cid.split("-")[1])))
    write_jsonl(os.path.join(raw_dir(key), "items.jsonl"), recs)
    return base_manifest(
        key, "GSM8K (main, test split)",
        {"hf_repo": "openai/gsm8k", "revision": REV, "file": "main/test-00000-of-00001.parquet",
         "url": URL, "homepage": "https://github.com/openai/grade-school-math"},
        {"spdx": "MIT", "url": "https://github.com/openai/grade-school-math/blob/master/LICENSE"},
        "GSM8K, Cobbe et al. 2021, 'Training Verifiers to Solve Math Word Problems', OpenAI, MIT licence.",
        "GSM8K has no native ids: id = 'test-<row index>' (0-based, 4 digits) in the pinned parquet. "
        "Seeded hash-rank sample of 100 from all 1319 test rows. final_answer = text after '####', commas removed.",
        len(ids), N, source_files=[src], items=items)
