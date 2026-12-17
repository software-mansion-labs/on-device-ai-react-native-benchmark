import json
import os
from common import *

ANN_URL = "https://dl.fbaipublicfiles.com/textvqa/data/TextVQA_0.5.1_val.json"
N = 200


def build():
    key = "textvqa"
    out = raw_dir(key)
    src = fetch_cached(ANN_URL, os.path.join(raw_dir(key, "source"), "TextVQA_0.5.1_val.json"))
    with open(os.path.join(RAW, src["path"]), encoding="utf-8") as f:
        data = json.load(f)["data"]
    byq = {str(d["question_id"]): d for d in data}
    qids = sorted(byq, key=int)
    chosen = select(qids, N)
    images = sorted({byq[q]["image_id"] for q in chosen})
    zf, rawf = remote_zip(TEXTVQA_IMAGES_ZIP)
    names = {n.rsplit("/", 1)[-1][:-4]: n for n in zf.namelist() if n.endswith(".jpg")}
    missing = [i for i in images if i not in names]
    if missing:
        raise RuntimeError("images not in zip: %s" % missing[:5])
    got = fetch_zip_members(TEXTVQA_IMAGES_ZIP, [names[i] for i in images],
                            lambda n: os.path.join(out, "images", os.path.basename(safe_member_name(n))))
    img_rec = {}
    for i in images:
        rec, data = got[names[i]]
        img_rec[i] = (rec, jpeg_size(data), names[i])
    recs, items = [], []
    for q in chosen:
        d = byq[q]
        rec, size, member = img_rec[d["image_id"]]
        r = {"id": q, "question": d["question"], "answers": d["answers"], "image_id": d["image_id"],
             "image_path": rec["path"]}
        recs.append(r)
        if size and (size[0], size[1]) != (d["image_width"], d["image_height"]):
            log("[textvqa] size differs for %s: %s vs %s" % (d["image_id"], size, (d["image_width"], d["image_height"])))
        items.append({"id": q, "question_id": int(q), "image_id": d["image_id"], "zip_member": member,
                      "flickr_original_url": d.get("flickr_original_url"),
                      "question_sha256": sha256_text(canonical_json(r)),
                      **rec})
    write_jsonl(os.path.join(out, "items.jsonl"), recs)
    return base_manifest(
        key, "TextVQA 0.5.1 validation",
        {"annotations": ANN_URL, "images_zip": TEXTVQA_IMAGES_ZIP,
         "homepage": "https://textvqa.org/dataset/",
         "note": "images read from the official zip with HTTP Range requests (only selected members)"},
        {"annotations": {"spdx": "CC-BY-4.0"}, "images": {"spdx": "CC-BY-2.0", "note": "Open Images (Flickr)"},
         "url": "https://textvqa.org/dataset/"},
        "TextVQA, Singh et al. 2019, 'Towards VQA Models That Can Read', Meta AI, annotations CC BY 4.0; "
        "images from Open Images, CC BY 2.0 (per-image Flickr author in flickr_original_url).",
        "Seeded hash-rank sample of 200 question_ids from all 5000 val questions; every image of a selected question is "
        "fetched (several questions can share an image). Item sha256 = image file; question_sha256 = canonical record "
        "in items.jsonl.",
        len(qids), N, unique_images=len(images), source_files=[src], items=items)
