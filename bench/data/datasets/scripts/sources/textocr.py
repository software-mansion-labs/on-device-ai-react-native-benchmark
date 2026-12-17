import json
import os
from common import *

ANN_URL = "https://dl.fbaipublicfiles.com/textvqa/data/textocr/TextOCR_0.1_val.json"
N = 150
MIN_WORDS = 3


def build():
    key = "textocr"
    out = raw_dir(key)
    tmp = tempdir()
    try:
        dest = os.path.join(tmp, "TextOCR_0.1_val.json")
        log("GET", ANN_URL)
        sha, nbytes = http_download(ANN_URL, dest)
        with open(dest, encoding="utf-8") as f:
            d = json.load(f)
    finally:
        rmtree(tmp)
    imgs, anns, i2a = d["imgs"], d["anns"], d["imgToAnns"]

    def legible(iid):
        return sum(1 for a in i2a.get(iid, []) if anns[a]["utf8_string"] != ".")

    pop = [i for i in sorted(imgs) if legible(i) >= MIN_WORDS]
    chosen = select(pop, N)
    zf, rawf = remote_zip(TEXTVQA_IMAGES_ZIP)
    names = {n.rsplit("/", 1)[-1][:-4]: n for n in zf.namelist() if n.endswith(".jpg")}
    got = fetch_zip_members(TEXTVQA_IMAGES_ZIP, [names[i] for i in chosen],
                            lambda n: os.path.join(out, "images", os.path.basename(safe_member_name(n))))
    sub = {"imgs": {}, "anns": {}, "imgToAnns": {}}
    items = []
    for i in chosen:
        rec, data = got[names[i]]
        sub["imgs"][i] = imgs[i]
        sub["imgToAnns"][i] = i2a.get(i, [])
        for a in sub["imgToAnns"][i]:
            sub["anns"][a] = anns[a]
        items.append({"id": i, "width": imgs[i]["width"], "height": imgs[i]["height"],
                      "zip_member": names[i], "n_words": len(i2a.get(i, [])), "n_legible": legible(i), **rec})
    ann = write_json(os.path.join(out, "annotations_subset.json"), sub)
    return base_manifest(
        key, "TextOCR 0.1 validation",
        {"annotations": ANN_URL, "images_zip": TEXTVQA_IMAGES_ZIP, "homepage": "https://textvqa.org/textocr/"},
        {"annotations": {"spdx": "CC-BY-4.0"}, "images": {"spdx": "CC-BY-2.0", "note": "Open Images (Flickr) via TextVQA"},
         "url": "https://textvqa.org/textocr/dataset/"},
        "TextOCR, Singh et al. 2021, 'TextOCR: Towards large-scale end-to-end reasoning for arbitrary-shaped "
        "scene text', Meta AI, CC BY 4.0; images from Open Images, CC BY 2.0.",
        "Population: TextOCR val images with >= %d legible words (utf8_string != '.'), sorted by image id; seeded "
        "hash-rank sample of 150. Annotation subset (TextOCR format) in annotations_subset.json; the full 40 MB val "
        "json was downloaded to a temp dir and deleted." % MIN_WORDS,
        len(pop), N,
        source_files=[{"url": ANN_URL, "sha256": sha, "bytes": nbytes, "kept": False}],
        derived_files=[ann], items=items)
