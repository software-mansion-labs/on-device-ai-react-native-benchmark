import base64
import csv
import hashlib
import io
import os
from common import *

BOXES = "https://storage.googleapis.com/openimages/v5/validation-annotations-bbox.csv"
META = "https://storage.googleapis.com/openimages/2018_04/validation/validation-images-with-rotation.csv"
CLASSES = "https://storage.googleapis.com/openimages/v7/oidv7-class-descriptions-boxable.csv"
IMG = "https://open-images-dataset.s3.amazonaws.com/validation/%s.jpg"
FACE = "/m/0dzct"
LIC = "https://creativecommons.org/licenses/by/2.0/"
N = 300


def _csv(url):
    log("GET", url)
    return http_get(url)


def build():
    key = "openimages-faces"
    out = raw_dir(key)
    raw_cls, raw_meta, raw_box = _csv(CLASSES), _csv(META), _csv(BOXES)
    cls = dict(r for r in csv.reader(io.StringIO(raw_cls.decode("utf-8"))) if len(r) == 2)
    if cls.get(FACE) != "Human face":
        raise RuntimeError("class id %s is %r" % (FACE, cls.get(FACE)))
    meta = {r["ImageID"]: r for r in csv.DictReader(io.StringIO(raw_meta.decode("utf-8")))}
    header, faces = None, {}
    rdr = csv.reader(io.StringIO(raw_box.decode("utf-8")))
    header = next(rdr)
    li = header.index("LabelName")
    for r in rdr:
        if r[li] == FACE:
            faces.setdefault(r[0], []).append(r)
    gi = header.index("IsGroupOf")

    def ok(iid):
        m = meta.get(iid)
        return (m is not None and m["License"] == LIC and m["Rotation"] in ("", "0", "0.0")
                and any(b[gi] == "0" for b in faces[iid]))

    pop = [i for i in sorted(faces) if ok(i)]
    chosen = select(pop, N)
    recs = parallel(lambda i: fetch_cached(IMG % i, os.path.join(out, "validation", i + ".jpg")), chosen)
    items, md5_mismatch = [], 0
    rows = [header]
    for iid, rec in zip(chosen, recs):
        m = meta[iid]
        with open(os.path.join(RAW, rec["path"]), "rb") as f:
            md5 = base64.b64encode(hashlib.md5(f.read()).digest()).decode()
        md5_ok = md5 == m["OriginalMD5"]
        md5_mismatch += not md5_ok
        rows += faces[iid]
        items.append({"id": iid, "n_face_boxes": len(faces[iid]),
                      "n_face_boxes_not_group": sum(1 for b in faces[iid] if b[gi] == "0"),
                      "license": m["License"], "author": m["Author"], "author_profile_url": m["AuthorProfileURL"],
                      "original_landing_url": m["OriginalLandingURL"], "original_md5_match": md5_ok, **rec})
    sio = io.StringIO()
    csv.writer(sio, lineterminator="\n").writerows(rows)
    box = write_text(os.path.join(out, "face_boxes_subset.csv"), sio.getvalue())
    src = [{"url": u, "sha256": sha256_bytes(b), "bytes": len(b), "kept": False}
           for u, b in ((CLASSES, raw_cls), (META, raw_meta), (BOXES, raw_box))]
    return base_manifest(
        key, "Open Images V7 validation, 'Human face' boxes",
        {"boxes": BOXES, "image_metadata": META, "classes": CLASSES, "images": IMG % "<ImageID>",
         "homepage": "https://storage.googleapis.com/openimages/web/index.html",
         "note": "V7 reuses the V5 validation box annotations (the V7 download page links these files)"},
        {"annotations": {"spdx": "CC-BY-4.0"}, "images": {"spdx": "CC-BY-2.0", "note": "per-image author in items"},
         "url": "https://storage.googleapis.com/openimages/web/factsfigures_v7.html"},
        "Open Images Dataset V7, Kuznetsova et al. 2020 / Google; annotations CC BY 4.0 by Google LLC; images CC BY "
        "2.0, credit each image's Flickr author (items[].author, author_profile_url).",
        "Population: validation images with >= 1 'Human face' (%s) box that is not IsGroupOf, licence exactly CC BY "
        "2.0, Rotation 0/empty (so boxes match the stored pixels), sorted by ImageID; seeded hash-rank sample of 300. "
        "All face boxes of those images (incl. group/depiction boxes) in face_boxes_subset.csv; the full CSVs are read "
        "into memory only. original_md5_match: file md5 equals Open Images OriginalMD5." % FACE,
        len(pop), N, md5_mismatches=md5_mismatch, source_files=src, derived_files=[box], items=items)
