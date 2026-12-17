import collections
import os
from common import *

ANN_ZIP = "http://images.cocodataset.org/annotations/annotations_trainval2017.zip"
MEMBER = "annotations/instances_val2017.json"
IMG_URL = "http://images.cocodataset.org/val2017/%s"
N = 500
# COCO licence ids (from the 'licenses' field). Kept: those allowing commercial use AND derivatives
# (we publish predictions/visualisations over the images).
KEEP = {4: "Attribution License (CC BY 2.0)",
        5: "Attribution-ShareAlike License (CC BY-SA 2.0)",
        7: "No known copyright restrictions (Flickr Commons)",
        8: "United States Government Work"}
DROP = {1: "Attribution-NonCommercial-ShareAlike (NC)", 2: "Attribution-NonCommercial (NC)",
        3: "Attribution-NonCommercial-NoDerivs (NC, ND)",
        6: "Attribution-NoDerivs (CC BY-ND 2.0): commercial OK but no derivatives; dropped to be safe because "
           "published visualisations with boxes are derivatives"}


def build():
    import json
    key = "coco"
    out = raw_dir(key)
    zf, rawf = remote_zip(ANN_ZIP)
    info = zf.getinfo(MEMBER)
    d = json.loads(zip_read(zf, rawf, MEMBER))
    lic = {l["id"]: l for l in d["licenses"]}
    for i in list(KEEP) + list(DROP):
        if i not in lic:
            raise RuntimeError("unexpected licence table: %s" % lic)
    per_img = collections.defaultdict(list)
    for a in d["annotations"]:
        per_img[a["image_id"]].append(a)
    imgs = {im["id"]: im for im in d["images"]}
    lic_counts = collections.Counter(im["license"] for im in d["images"])
    pop = sorted(i for i, im in imgs.items()
                 if im["license"] in KEEP and any(not a["iscrowd"] for a in per_img[i]))
    chosen = select([str(i) for i in pop], N)
    chosen = [int(c) for c in chosen]

    def get(iid):
        im = imgs[iid]
        dest = os.path.join(out, "val2017", im["file_name"])
        return fetch_cached(IMG_URL % im["file_name"], dest)

    recs = parallel(get, chosen)
    items = []
    for iid, rec in zip(chosen, recs):
        im = imgs[iid]
        items.append({"id": iid, "file_name": im["file_name"], "width": im["width"], "height": im["height"],
                      "license_id": im["license"], "flickr_url": im.get("flickr_url"),
                      "n_annotations": len(per_img[iid]), **rec})
    sub = {"info": d["info"], "licenses": d["licenses"], "categories": d["categories"],
           "images": [imgs[i] for i in chosen],
           "annotations": [a for i in chosen for a in per_img[i]]}
    ann = write_json(os.path.join(out, "instances_val2017_subset.json"), sub)
    return base_manifest(
        key, "COCO 2017 val, commercial-friendly per-image licences",
        {"annotations_zip": ANN_ZIP, "member": MEMBER, "member_crc32": "%08x" % info.CRC,
         "member_bytes": info.file_size, "images": "http://images.cocodataset.org/val2017/<file_name>",
         "homepage": "https://cocodataset.org/"},
        {"annotations": {"spdx": "CC-BY-4.0"}, "images": "per-image Flickr licence, see items[].license_id",
         "kept_licence_ids": {str(k): v for k, v in KEEP.items()},
         "dropped_licence_ids": {str(k): v for k, v in DROP.items()},
         "val2017_images_per_licence_id": {str(k): v for k, v in sorted(lic_counts.items())},
         "licence_table": d["licenses"]},
        "COCO, Lin et al. 2014, 'Microsoft COCO: Common Objects in Context', annotations CC BY 4.0 (COCO "
        "Consortium); images from Flickr under the per-image licence in the 'licenses' table (author via flickr_url).",
        "Population: val2017 images with licence id in {4,5,7,8} and >= 1 non-crowd instance annotation, sorted by "
        "image id; seeded hash-rank sample of 500 over str(image_id). Subset annotations (all instances of the chosen "
        "images, COCO format, for pycocotools) in instances_val2017_subset.json. Only the instances member was read "
        "from the 253 MB annotations zip via HTTP Range.",
        len(pop), N, derived_files=[ann], items=items)
