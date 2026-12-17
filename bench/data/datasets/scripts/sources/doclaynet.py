import collections
import json
import os
import re
from common import *

BASE = "https://codait-cos-dax.s3.us.cloud-object-storage.appdomain.cloud/dax-doclaynet/1.0.0/"
CORE, EXTRA = BASE + "DocLayNet_core.zip", BASE + "DocLayNet_extra.zip"
PER_CATEGORY = 25  # 6 categories -> 150
MIN_WORDS = 50
STOP = {"the", "of", "and", "to", "in", "is", "for", "that", "with", "on", "by", "as", "are", "be", "this", "or"}


def english(text):
    words = re.findall(r"[A-Za-z]+", text)
    letters = re.findall(r"[^\W\d_]", text)
    if len(text.split()) < MIN_WORDS or not letters:
        return False
    ascii_ratio = sum(1 for c in letters if c.isascii()) / len(letters)
    stop_ratio = sum(1 for w in words if w.lower() in STOP) / max(1, len(words))
    # PDFs whose text layer lost inter-word spaces ("operateoverarelatively") give unusable ground truth
    merged_ratio = sum(1 for w in words if len(w) > 15) / max(1, len(words))
    return ascii_ratio >= 0.98 and stop_ratio >= 0.08 and merged_ratio <= 0.02


SCRIPT = re.compile(r"\$[_^]\{([^{}$]*)\}\$")


def clean(t):
    """DocLayNet marks sub/superscripts as $_{x}$ / $^{x}$; keep the plain characters."""
    return SCRIPT.sub(r"\1", t).strip()


def reading_order(cells, boxes, W):
    """Heuristic reading order: layout boxes split into bands by full-width boxes; inside a band the left
    column (box centre < W/2) precedes the right column, each top-to-bottom. Cells go to the box containing
    their centre (unassigned cells form their own pseudo-boxes); inside a box, sort by line (y) then x."""
    def centre(b):
        return b[0] + b[2] / 2.0, b[1] + b[3] / 2.0

    groups = [[] for _ in boxes]
    loose = []
    for c in cells:
        cx, cy = centre(c["bbox"])
        hit = None
        for k, b in enumerate(boxes):
            if b[0] - 2 <= cx <= b[0] + b[2] + 2 and b[1] - 2 <= cy <= b[1] + b[3] + 2:
                if hit is None or b[2] * b[3] < boxes[hit][2] * boxes[hit][3]:
                    hit = k
        (groups[hit] if hit is not None else loose).append(c)
    units = [(b, g) for b, g in zip(boxes, groups) if g] + [(c["bbox"], [c]) for c in loose]
    full = sorted([u for u in units if u[0][2] > 0.55 * W], key=lambda u: u[0][1])
    cols = [u for u in units if u[0][2] <= 0.55 * W]
    ordered, prev = [], -1e9
    for sep in full + [None]:
        top = sep[0][1] if sep else 1e9
        band = [u for u in cols if prev <= centre(u[0])[1] < top]
        left = sorted([u for u in band if centre(u[0])[0] < W / 2.0], key=lambda u: u[0][1])
        right = sorted([u for u in band if centre(u[0])[0] >= W / 2.0], key=lambda u: u[0][1])
        ordered += left + right
        if sep:
            ordered.append(sep)
            prev = top
    lines = []
    for _, g in ordered:
        # group cells into visual lines: a cell joins the current line if its vertical centre lies within
        # the line's first cell's vertical extent; lines top-to-bottom, cells left-to-right
        g = sorted(g, key=lambda c: c["bbox"][1] + c["bbox"][3] / 2.0)
        cur, cur_box = [], None
        rows = []
        for c in g:
            cy = c["bbox"][1] + c["bbox"][3] / 2.0
            if cur and cur_box[1] - 1 <= cy <= cur_box[1] + cur_box[3] + 1:
                cur.append(c)
            else:
                if cur:
                    rows.append(cur)
                cur, cur_box = [c], c["bbox"]
        if cur:
            rows.append(cur)
        for r in rows:
            t = " ".join(clean(c["text"]) for c in sorted(r, key=lambda c: c["bbox"][0]) if clean(c["text"]))
            t = re.sub(r"\s+", " ", t).strip()
            if t:
                lines.append(t)
    return "\n".join(lines)


def build():
    key = "doclaynet"
    out = raw_dir(key)
    import queue
    # a fixed pool of zip handles shared by the worker threads (parsing the central directory of these zips
    # costs ~10-25 MB of Range reads, so handles are created once, not per thread)
    pools = {"core": queue.Queue(), "extra": queue.Queue()}
    for _ in range(6):
        pools["core"].put(remote_zip(CORE))
        pools["extra"].put(remote_zip(EXTRA))

    def member(which, name):
        h = pools[which].get()
        try:
            return zip_read(h[0], h[1], name)
        finally:
            pools[which].put(h)

    core, core_raw = remote_zip(CORE)
    coco = json.loads(zip_read(core, core_raw, "COCO/test.json"))
    anns = collections.defaultdict(list)
    for a in coco["annotations"]:
        anns[a["image_id"]].append(a)
    by_cat = collections.defaultdict(list)
    for im in coco["images"]:
        # precedence 0 = primary annotation; skip pages whose text layer came from OCR (e.g. '*_AdobeOCR.pdf'),
        # so the ground truth is born-digital PDF text
        if im["precedence"] == 0 and "ocr" not in im["doc_name"].lower():
            by_cat[im["doc_category"]].append(im)
    chosen, tried = [], collections.Counter()
    for cat in sorted(by_cat):
        ims = sorted(by_cat[cat], key=lambda im: rank(SEED, im["file_name"][:-4]))
        got, pos = 0, 0
        while got < PER_CATEGORY and pos < len(ims):
            batch = ims[pos:pos + 12]
            pos += len(batch)
            fetched = parallel(lambda im: json.loads(member("extra", "JSON/%s.json" % im["file_name"][:-4]))["cells"],
                               batch, workers=6)
            for im, cells in zip(batch, fetched):  # evaluated strictly in rank order
                if got == PER_CATEGORY:
                    break
                tried[cat] += 1
                text = reading_order(cells, [a["bbox"] for a in anns[im["id"]]], im["width"])
                if english(text):
                    chosen.append((cat, im, cells, text))
                    got += 1
        if got < PER_CATEGORY:
            raise RuntimeError("only %d English pages in %s" % (got, cat))
    chosen.sort(key=lambda x: x[1]["id"])
    items = []

    def png(x):
        h = x[1]["file_name"]
        return write_bytes(os.path.join(out, "PNG", h), member("core", "PNG/" + h))

    pngs = parallel(png, chosen, workers=6)
    for (cat, im, cells, text), img in zip(chosen, pngs):
        h = im["file_name"][:-4]
        cj = write_json(os.path.join(out, "JSON", h + ".json"), {"cells": cells})
        gt = write_text(os.path.join(out, "gt", h + ".txt"), text + "\n")
        items.append({"id": h, "coco_image_id": im["id"], "doc_category": cat, "doc_name": im["doc_name"],
                      "page_no": im["page_no"], "collection": im["collection"], "width": im["width"],
                      "height": im["height"], "gt_words": len(text.split()), **img,
                      "files": [dict(role="cells_json", **cj), dict(role="gt_text", **gt)]})
    sub = {"categories": coco["categories"], "images": [x[1] for x in chosen],
           "annotations": [a for x in chosen for a in anns[x[1]["id"]]]}
    ann = write_json(os.path.join(out, "test_subset_coco.json"), sub)
    return base_manifest(
        key, "DocLayNet 1.0 test split, English printed pages + text ground truth",
        {"core_zip": CORE, "extra_zip": EXTRA, "members": ["COCO/test.json", "PNG/<hash>.png", "JSON/<hash>.json"],
         "homepage": "https://github.com/DS4SD/DocLayNet",
         "note": "only the selected members are read from the 30 GB + 8 GB zips via HTTP Range"},
        {"spdx": "CDLA-Permissive-1.0", "url": "https://github.com/DS4SD/DocLayNet/blob/main/LICENSE"},
        "DocLayNet, Pfitzmann et al. 2022, 'DocLayNet: A Large Human-Annotated Dataset for Document-Layout "
        "Analysis', IBM Research, CDLA-Permissive-1.0.",
        "Test split, precedence 0 only, excluding documents whose name contains 'OCR' (scanned pages with an OCR text layer, e.g. *_AdobeOCR.pdf). Per doc_category (6), pages ranked by sha256(seed:page_hash); walk the ranking "
        "and keep the first 25 whose PDF text passes the English filter (>= %d words, >= 98%% ASCII letters, >= 8%% "
        "English stopwords, <= 2%% words longer than 15 letters i.e. no lost word spaces) -> 150 pages. Ground truth gt/<hash>.txt = PDF text cells from DocLayNet_extra JSON, "
        "cells grouped into visual lines (joined by spaces), $_{x}$/$^{x}$ markup reduced to x, in a heuristic reading order (see scripts/sources/doclaynet.py reading_order); raw cells "
        "kept in JSON/<hash>.json for order-insensitive scoring. Layout boxes for the 150 pages in "
        "test_subset_coco.json." % MIN_WORDS,
        len(coco["images"]), PER_CATEGORY * len(by_cat),
        strata={c: PER_CATEGORY for c in sorted(by_cat)}, candidates_examined=dict(tried),
        derived_files=[ann], items=items)
