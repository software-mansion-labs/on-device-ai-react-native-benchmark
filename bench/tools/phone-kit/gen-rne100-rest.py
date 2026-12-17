"""Plans for the rest of the suite on react-native-executorch 1.0.0 (2026-12-08): copies the inputs and settings of the
latest full plan of each system, with the model ids of the 1.0.0 exports where the old file no longer loads."""
import json, glob, os, collections, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.realpath(__file__)), '..', '..', '..'))
OUT = f'{ROOT}/bench/results/runs/2026-12-07-rne-100/plans'
STAMP = '093000'
SUB = {'qwen3-1.7b-rne-mlx-int4': 'qwen3-1.7b-rne-mlx-int4-v100', 'whisper-base.en-rne-mlx-int8': 'whisper-base.en-rne-mlx-int8-v100',
       'all-minilm-l6-v2-rne-coreml-int8': 'all-minilm-l6-v2-rne-coreml-int8-v100',
       'gemma-4-e2b-omni-rne-xnnpack-8da4w': 'gemma-4-e2b-omni-rne-xnnpack-8da4w-v0111', 'gemma-4-e2b-omni-rne-mlx-int4': 'gemma-4-e2b-omni-rne-mlx-int4-v0111'}
idx = collections.defaultdict(list)
for fn in sorted(glob.glob(f'{ROOT}/bench/results/runs/*/plans/measure-*.json')):
    if any(k in fn for k in ('rne-100', 'sttlevel', 'bfcl600', 'vulkan-timeout', 'vkcheck', 'repro')): continue  # other inputs than the suite
    try: p = json.load(open(fn))
    except Exception: continue
    name = os.path.basename(fn)
    plat = 'android' if 'android' in name else 'ios' if 'ios' in name else None
    if not plat or len(p.get('steps', [])) != 1: continue
    s = p['steps'][0]
    if not s.get('adapterId', '').startswith('react-native-executorch/'): continue
    ds = sorted({(i.get('dataset') or i.get('id', '').split(':')[0]) for i in s.get('inputs', [])})
    if len(ds) != 1: continue
    idx[(plat, s['adapterId'].split('/')[1], s['modelId'], ds[0])].append((len(s['inputs']), fn))
# (slug, platform, adapter, source model, dataset, model override or None)
A, I = 'android', 'ios'
X, Q = 'qwen3-1.7b-rne-xnnpack-8da4w', 'qwen3-1.7b-rne-mlx-int4'
W = 'whisper-base.en-rne-'
T = [
 # iPhone
 ('gsm8k-ios-xnnpack', I, 'llm', X, 'gsm8k', None), ('ifeval-ios-xnnpack', I, 'llm', X, 'ifeval', None),
 ('coco-ios-yolo-xnnpack', I, 'vision-yolo', 'yolo26n-640-rne-xnnpack-int8', 'coco', None), ('coco-ios-yolo-coreml', I, 'vision-yolo', 'yolo26n-640-rne-coreml-fp16', 'coco', None),
 ('faces-ios-xnnpack', I, 'vision-blazeface', 'blazeface-rne-xnnpack-fp32', 'openimages-faces', None),
 ('ocr-doc-ios-xnnpack', I, 'vision-ocr', 'pp-ocrv6-small-rne-xnnpack-int8', 'doclaynet', None), ('ocr-scene-ios-xnnpack', I, 'vision-ocr', 'pp-ocrv6-small-rne-xnnpack-int8', 'textocr', None),
 ('ocr-doc-ios-coreml', I, 'vision-ocr', 'pp-ocrv6-small-rne-coreml-int8', 'doclaynet', None), ('ocr-scene-ios-coreml', I, 'vision-ocr', 'pp-ocrv6-small-rne-coreml-int8', 'textocr', None),
 ('stt-fleurs-ios-xnnpack', I, 'stt', W + 'xnnpack-fp32', 'fleurs', None), ('stt-fleurs-ios-coreml', I, 'stt', W + 'coreml-fp16', 'fleurs', None),
 ('stt-fleurs-ios-mlx-int8', I, 'stt', W + 'mlx-int8', 'fleurs', None), ('stt-fleurs-ios-int8', I, 'stt', W + 'xnnpack-int8', 'fleurs', None),
 ('stt-ls-ios-int8', I, 'stt', W + 'xnnpack-fp32', 'librispeech', W + 'xnnpack-int8'),
 ('stt-longform-ios-xnnpack', I, 'stt', W + 'xnnpack-fp32', 'librispeech-longform', None), ('stt-longform-ios-coreml', I, 'stt', W + 'coreml-fp16', 'librispeech-longform', None),
 ('stt-longform-ios-int8', I, 'stt', W + 'xnnpack-int8', 'librispeech-longform', None), ('stt-longform-ios-mlx-int8', I, 'stt', W + 'mlx-int8', 'librispeech-longform', None),
 ('vlm-ios-gemma-xnnpack-v0111', I, 'vlm', 'gemma-4-e2b-omni-rne-xnnpack-8da4w', 'textvqa', None),
 ('bfcl-ios-own', I, 'tools', X, 'bfcl', None), ('bfcl-ios-example', I, 'tools-example', X, 'bfcl', None), ('bfcl-ios-grammar', I, 'tools-grammar', X, 'bfcl', None),
 ('structured-ios-grammar', I, 'structured-grammar', X, 'structured-output', None),
 ('bfcl-ios-hammer', I, 'tools-hammer', 'hammer2.1-1.5b-rne-xnnpack-8da4w', 'bfcl', None), ('bfcl-ios-hammer-lenient', I, 'tools-hammer-lenient', 'hammer2.1-1.5b-rne-xnnpack-8da4w', 'bfcl', None),
 ('tts-ios-reverb-xnnpack', I, 'tts-reverb', 'reverb-rne-xnnpack-8da8w', 'ljspeech-text', None), ('tts-ios-reverb-mlx', I, 'tts-reverb', 'reverb-rne-mlx-coreml-int8', 'ljspeech-text', None),
 ('sttlive-ios-xnnpack', I, 'stt-live', W + 'xnnpack-fp32', 'librispeech-longform', None), ('sttlive-ios-coreml', I, 'stt-live', W + 'coreml-fp16', 'librispeech-longform', None),
 ('sttlive-ios-int8', I, 'stt-live', W + 'xnnpack-fp32', 'librispeech-longform', W + 'xnnpack-int8'),
 ('gsm8k-ios-mlx', I, 'llm', Q, 'gsm8k', None), ('ifeval-ios-mlx', I, 'llm', Q, 'ifeval', None),
 ('bfcl-ios-mlx-hammer-lenient', I, 'tools-hammer-lenient', 'hammer2.1-1.5b-rne-mlx-int4', 'bfcl', None),
 # S23
 ('gsm8k-android-xnnpack', A, 'llm', X, 'gsm8k', None), ('ifeval-android-xnnpack', A, 'llm', X, 'ifeval', None),
 ('coco-android-yolo-xnnpack', A, 'vision-yolo', 'yolo26n-640-rne-xnnpack-int8', 'coco', None), ('coco-android-yolo-vulkan', A, 'vision-yolo', 'yolo26n-640-rne-vulkan-fp16', 'coco', None),
 ('faces-android-xnnpack', A, 'vision-blazeface', 'blazeface-rne-xnnpack-fp32', 'openimages-faces', None), ('faces-android-vulkan', A, 'vision-blazeface', 'blazeface-rne-vulkan-fp16', 'openimages-faces', None),
 ('ocr-doc-android-xnnpack', A, 'vision-ocr', 'pp-ocrv6-small-rne-xnnpack-int8', 'doclaynet', None), ('ocr-scene-android-xnnpack', A, 'vision-ocr', 'pp-ocrv6-small-rne-xnnpack-int8', 'textocr', None),
 ('ocr-doc-android-vulkan', A, 'vision-ocr', 'pp-ocrv6-small-rne-vulkan-fp16', 'doclaynet', None), ('ocr-scene-android-vulkan', A, 'vision-ocr', 'pp-ocrv6-small-rne-vulkan-fp16', 'textocr', None),
 ('stt-fleurs-android-xnnpack', A, 'stt', W + 'xnnpack-fp32', 'fleurs', None), ('stt-fleurs-android-vulkan', A, 'stt', W + 'vulkan-fp16', 'fleurs', None),
 ('stt-fleurs-android-qnn-fp16', A, 'stt', W + 'xnnpack-fp32', 'fleurs', W + 'qnn-fp16'), ('stt-fleurs-android-qnn-int8', A, 'stt', W + 'xnnpack-fp32', 'fleurs', W + 'qnn-int8'),
 ('stt-fleurs-android-int8', A, 'stt', W + 'xnnpack-int8', 'fleurs', None), ('stt-ls-android-int8', A, 'stt', W + 'xnnpack-fp32', 'librispeech', W + 'xnnpack-int8'),
 ('stt-longform-android-vulkan', A, 'stt', W + 'vulkan-fp16', 'librispeech-longform', None), ('stt-longform-android-int8', A, 'stt', W + 'xnnpack-int8', 'librispeech-longform', None),
 ('stt-longform-android-qnn-int8', A, 'stt', W + 'xnnpack-fp32', 'librispeech-longform', W + 'qnn-int8'),
 ('bfcl-android-own', A, 'tools', X, 'bfcl', None), ('bfcl-android-example', A, 'tools-example', X, 'bfcl', None), ('bfcl-android-grammar', A, 'tools-grammar', X, 'bfcl', None),
 ('bfcl-android-vulkan-lenient', A, 'tools-lenient', 'qwen3-1.7b-rne-vulkan-8da4w', 'bfcl', None),
 ('structured-android-grammar', A, 'structured-grammar', X, 'structured-output', None),
 ('tts-android-reverb-xnnpack', A, 'tts-reverb', 'reverb-rne-xnnpack-8da8w', 'ljspeech-text', None),
 ('bfcl-android-hammer', A, 'tools-hammer', 'hammer2.1-1.5b-rne-xnnpack-8da4w', 'bfcl', None), ('bfcl-android-hammer-lenient', A, 'tools-hammer-lenient', 'hammer2.1-1.5b-rne-xnnpack-8da4w', 'bfcl', None),
 ('sttlive-android-xnnpack', A, 'stt-live', W + 'xnnpack-fp32', 'librispeech-longform', None), ('sttlive-android-vulkan', A, 'stt-live', W + 'vulkan-fp16', 'librispeech-longform', None),
 ('sttlive-android-int8', A, 'stt-live', W + 'xnnpack-fp32', 'librispeech-longform', W + 'xnnpack-int8'), ('sttlive-android-qnn-int8', A, 'stt-live', W + 'xnnpack-fp32', 'librispeech-longform', W + 'qnn-int8'),
 ('d2-android-gemma-xnnpack-v0111', A, 'llm', 'gemma-4-e2b-omni-rne-xnnpack-8da4w', 'engine', None), ('vlm-android-gemma-xnnpack-v0111', A, 'vlm', 'gemma-4-e2b-omni-rne-xnnpack-8da4w', 'textvqa', None),
 ('d2-android-gemma-vulkan-v1', A, 'llm', 'gemma-4-e2b-omni-rne-vulkan-8da4w-v1', 'engine', None), ('vlm-android-gemma-vulkan-v1', A, 'vlm', 'gemma-4-e2b-omni-rne-vulkan-8da4w-v1', 'textvqa', None),
]
for slug, plat, ad, model, ds, override in T:
    c = idx.get((plat, ad, model, ds))
    if not c: print('NO SOURCE', slug); continue
    n = max(x[0] for x in c); src = [fn for k, fn in c if k == n][-1]
    p = json.load(open(src)); s = p['steps'][0]
    s['modelId'] = override or SUB.get(model, model)
    pid = f'measure-2026-12-08-rne100-{slug}-{STAMP}'
    p['description'] = f'react-native-executorch 1.0.0 pass, rest of the suite (2026-12-08): inputs of {p["planId"]}'
    p['planId'] = pid
    json.dump(p, open(f'{OUT}/{pid}.json', 'w'), indent=1)
    print(f'{plat:8}{slug:36}{s["modelId"]:44} n{n:4} rep{p["settings"].get("repeats")} <- {os.path.basename(src)[8:60]}')
