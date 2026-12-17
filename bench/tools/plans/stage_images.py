#!/usr/bin/env python3
"""Re-encode dataset PNGs as JPEG (D3 3.7). Runs in the datasets venv (Pillow):

  bench/data/datasets/.venv/bin/python -I bench/tools/plans/stage_images.py pairs.json

pairs.json = [[src.png, dst.jpg], ...]. The app's JS image decoder (RNE, ORT and fast-tflite adapters) reads baseline
JPEG only, so DocLayNet pages and ObjectNet photos get a staged JPEG copy that every system receives: RGB (alpha
flattened on white), quality 95, 4:4:4 chroma, no resize. ObjectNet (`/objectnet/` in the source path): 2 px are cropped
from each side first, which removes the dataset's red border (its licence asks for that at inference time). Existing
dst files are kept. Called by tools/plans/datafiles.py (genplan.py and driver.py seed-data); never imported by them.
"""
from __future__ import annotations

import json
import os
import sys

from PIL import Image

QUALITY = 95
OBJECTNET_BORDER_PX = 2


def main(argv: list[str]) -> int:
    pairs = json.load(open(argv[1])) if len(argv) > 1 else json.load(sys.stdin)
    done = skipped = 0
    for src, dst in pairs:
        if os.path.exists(dst):
            skipped += 1
            continue
        im = Image.open(src)
        if im.mode in ("RGBA", "LA", "P"):
            rgba = im.convert("RGBA")
            bg = Image.new("RGB", rgba.size, (255, 255, 255))
            bg.paste(rgba, mask=rgba.split()[3])
            im = bg
        else:
            im = im.convert("RGB")
        if "/objectnet/" in src.replace(os.sep, "/"):
            b = OBJECTNET_BORDER_PX
            im = im.crop((b, b, im.width - b, im.height - b))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + ".tmp"
        im.save(tmp, "JPEG", quality=QUALITY, subsampling=0, optimize=False, progressive=False)
        os.replace(tmp, dst)
        done += 1
    print(json.dumps({"staged": done, "kept": skipped}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
