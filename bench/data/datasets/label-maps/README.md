# Vendor label maps

`objectnet-vendor-labels.json` maps the image labels of Apple Vision (`VNClassifyImageRequest`, snake_case) and ML Kit
Image Labeling (bundled base model, Title Case) to ObjectNet class labels, for `score.py classification --label-map`
(D3 3.7, expo-ai-kit `vision-labels`). Keys are matched case-insensitively.

- Written by hand on 2026-11-20 from the labels the two engines returned on the 1,000 ObjectNet images of the manifest
  (321 distinct Apple labels, 200 ML Kit labels). Labels the engines never returned on these images are not covered.
- Only labels that name the object are mapped. Category labels (`structure`, `material`, `container`, `Product`, ...)
  are left out. A label that covers several ObjectNet classes lists all of them and any of them counts
  (`bottle` -> beer, water, wine and pill bottle; `bowl` -> both bowl classes; `shoes` -> both shoe classes).
- Items whose ObjectNet class is not a target of any label are not scored, so the denominator is smaller than 1,000
  and differs from an ImageNet classifier's. The two engines share one map, but each can only reach the classes its
  own labels point to: report the result as a vendor-taxonomy number, not as ObjectNet top-1.
