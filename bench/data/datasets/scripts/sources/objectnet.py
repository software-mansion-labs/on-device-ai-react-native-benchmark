import json
import os
from common import *

URL = "https://objectnet.dev/downloads/objectnet-1.0.zip"  # 197 GB, read via HTTP Range
MIRROR = "https://www.dropbox.com/s/raw/cxeztdtm16nzvuw/objectnet-1.0.zip"
# The zip password is published on https://objectnet.dev/download.html so that every user reads the licence
# (no training on ObjectNet; keep the red border on published images). Set OBJECTNET_ACCEPT_LICENSE=1 to
# confirm you have read https://objectnet.dev/download.html#license.
PASSWORD = b"objectnetisatestset"
PREFIX = "objectnet-1.0/"
N = 1000

_zip = None


def _member(name):
    """Worker (separate process): ZipCrypto decryption is CPU-bound pure Python."""
    global _zip
    if _zip is None:
        zf, rawf = remote_zip(URL)
        zf.setpassword(PASSWORD)
        _zip = (zf, rawf)
    zf, rawf = _zip
    return zip_read(zf, rawf, name)


def _fetch(args):
    name, dest = args
    if os.path.exists(dest):
        with open(dest, "rb") as f:
            data = f.read()
    else:
        data = _member(name)
        write_bytes(dest, data)
    return {"path": os.path.relpath(dest, RAW), "sha256": sha256_bytes(data), "bytes": len(data)}


def build():
    if os.environ.get("OBJECTNET_ACCEPT_LICENSE") != "1":
        raise RuntimeError("ObjectNet has a custom licence (no training; keep the red border when publishing "
                           "images). Read https://objectnet.dev/download.html#license, then re-run with "
                           "OBJECTNET_ACCEPT_LICENSE=1.")
    key = "objectnet"
    out = raw_dir(key)
    zf, rawf = remote_zip(URL)
    zf.setpassword(PASSWORD)
    maps = {}
    for m in ["objectnet_to_imagenet_1k.json", "folder_to_objectnet_label.json", "imagenet_to_label_2012_v2",
              "pytorch_to_imagenet_2012_id.json"]:
        maps[m] = zip_read(zf, rawf, PREFIX + "mappings/" + m)
        write_bytes(os.path.join(out, "mappings", m), maps[m])
    lic = write_bytes(os.path.join(out, "LICENSE"), zip_read(zf, rawf, PREFIX + "LICENSE"))
    on2in = json.loads(maps["objectnet_to_imagenet_1k.json"])
    folder2label = json.loads(maps["folder_to_objectnet_label.json"])
    in_labels = [l.strip() for l in maps["imagenet_to_label_2012_v2"].decode("utf-8").splitlines() if l.strip()]
    if len(in_labels) != 1000:
        raise RuntimeError("expected 1000 ImageNet labels, got %d" % len(in_labels))
    # imagenet_to_label_2012_v2 is in ImageNet-2012-id order (line i = 2012 id i); convert to the usual
    # PyTorch/torchvision class index with the inverse of pytorch_to_imagenet_2012_id.json
    pt2in = {int(k): int(v) for k, v in json.loads(maps["pytorch_to_imagenet_2012_id.json"]).items()}
    in2pt = {v: k for k, v in pt2in.items()}
    class_map = {}
    for label, names in sorted(on2in.items()):
        ids = []
        for n in names.split(";"):
            if in_labels.count(n.strip()) != 1:
                raise RuntimeError("ambiguous ImageNet name %r" % n)
            ids.append(in2pt[in_labels.index(n.strip())])
        folders = sorted(f for f, l in folder2label.items() if l == label)
        class_map[label] = {"folders": folders, "imagenet_names": [n.strip() for n in names.split(";")],
                            "imagenet_1k_ids": sorted(ids)}
    folder_label = {f: l for l, c in class_map.items() for f in c["folders"]}
    by_class = {}
    for info in zf.infolist():
        n = info.filename
        if n.endswith(".png") and n.startswith(PREFIX + "images/"):
            folder = n[len(PREFIX + "images/"):].split("/")[0]
            if folder in folder_label:
                by_class.setdefault(folder_label[folder], []).append(n[len(PREFIX + "images/"):])
    labels = sorted(by_class)
    if len(labels) != 113:
        raise RuntimeError("expected 113 overlapping classes with images, got %d" % len(labels))
    extra = N - 8 * len(labels)  # 96 classes get 9 images, 17 get 8
    nine = set(sorted(labels, key=lambda l: rank(SEED, l))[:extra])
    chosen = []
    for l in labels:
        chosen += [(l, p) for p in select(sorted(by_class[l]), 9 if l in nine else 8)]
    from concurrent.futures import ProcessPoolExecutor
    jobs = [(PREFIX + "images/" + p, os.path.join(out, "images", p)) for _, p in chosen]
    with ProcessPoolExecutor(max_workers=6) as ex:
        recs = list(ex.map(_fetch, jobs, chunksize=4))
    items = []
    for (l, p), rec in zip(chosen, recs):
        items.append({"id": p[:-4], "objectnet_label": l, "folder": p.split("/")[0],
                      "imagenet_1k_ids": class_map[l]["imagenet_1k_ids"], "zip_member": PREFIX + "images/" + p, **rec})
    cm = write_json(os.path.join(out, "class_mapping.json"), class_map)
    return base_manifest(
        key, "ObjectNet 1.0, 113 classes overlapping ImageNet-1k",
        {"url": URL, "mirror": MIRROR, "download_page": "https://objectnet.dev/download.html",
         "note": "only the selected members are read from the 197 GB zip via HTTP Range; members are ZipCrypto "
                 "encrypted with the password published on the download page"},
        {"spdx": "LicenseRef-ObjectNet-1.0", "base": "CC-BY-4.0 with extra terms",
         "terms": ["must not be used to train models", "images shown publicly must keep the 1-pixel red border",
                   "attribution required"],
         "url": "https://objectnet.dev/download.html#license", "licence_file": lic},
        "ObjectNet, Barbu et al. 2019, 'ObjectNet: A large-scale bias-controlled dataset for pushing the limits of "
        "object recognition models', NeurIPS 2019 (objectnet.dev).",
        "Population: PNGs in folders whose ObjectNet label is a key of mappings/objectnet_to_imagenet_1k.json "
        "(113 labels). Balanced: labels ranked by sha256(seed:label); the first 96 get 9 images, the other 17 get 8 "
        "(= 1000); within a label, seeded hash-rank sample over '<folder>/<file>.png'. id = '<folder>/<file stem>'. "
        "Images include ObjectNet's 1-pixel red border, which must be cropped before inference. class_mapping "
        "below (and raw/objectnet/class_mapping.json) maps each label to ImageNet-1k class indices in the standard "
        "PyTorch/torchvision order (0-999), derived from mappings/imagenet_to_label_2012_v2 (2012-id order) via "
        "mappings/pytorch_to_imagenet_2012_id.json.",
        sum(len(v) for v in by_class.values()), N, class_mapping=class_map,
        derived_files=[cm] + [{"path": "objectnet/mappings/" + m, "sha256": sha256_bytes(b), "bytes": len(b)}
                              for m, b in sorted(maps.items())],
        items=items)
