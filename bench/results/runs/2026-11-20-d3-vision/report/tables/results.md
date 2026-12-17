# Results with 95 % CIs

## SM-S911B (android): Vision, ObjectNet classification / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-image-labeling-bundled · system [native] | System | 1000 | 0 | 154 [153, 156] | 182 | 29.8 | – | 110 | top1 5.2 % [3.5 %, 6.8 %] |  |

## SM-S911B (android): Vision, COCO detection / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 164 [163, 165] | 176 | 12.8 | – | 449 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · xnnpack [onnx] | S | 500 | 0 | 230 [228, 234] | 284 | 37.2 | – | 476 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · cpu [onnx] | S | 500 | 0 | 234 [233, 236] | 252 | 17.0 | – | 388 | mAP 43.3 % [42.3 %, 47.2 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · cpu [onnx] | S | 500 | 0 | 249 [247, 250] | 263 | 13.9 | – | 417 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · gpu [onnx] | S | 500 | 0 | 256 [254, 258] | 272 | 23.2 | – | 461 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 513 [509, 517] | 572 | 56.4 | – | 557 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · xnnpack [onnx] | S | 500 | 0 | 897 [893, 902] | 968 | 75.3 | – | 756 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · cpu [onnx] | S | 500 | 0 | 1771 [1768, 1775] | 1898 | 101 | – | 560 | mAP 41.9 % [40.5 %, 46.0 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · cpu [onnx] | S | 500 | 0 | 1877 [1874, 1879] | 1936 | 44.7 | – | 519 | mAP 50.4 % [49.4 %, 54.2 %] |  |

## SM-S911B (android): Vision, Open Images faces / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · gpu [native] | S | 300 | 0 | 14.0 [13.4, 14.7] | 21.7 | 6.48 | – | 176 | AP50 42.1 % [35.7 %, 48.3 %] |  |
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · cpu [native] | S | 300 | 0 | 14.3 [13.7, 14.7] | 22.1 | 5.89 | – | 93.1 | AP50 39.0 % [33.1 %, 44.8 %] |  |
| expo-ai-kit 0.18.2 · mlkit-face-detection-bundled · system [native] | System | 300 | 0 | 59.9 [57.2, 62.1] | 80.5 | 21.5 | – | 92.5 | AP50 64.7 % [58.4 %, 71.1 %] |  |

## SM-S911B (android): OCR, DocLayNet pages / document

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-text-recognition-v2-latin-system · system [native] | System | 150 | 0 | 315 [297, 334] | 547 | 177 | – | 140 | cer 19.9 % [16.0 %, 24.4 %] |  |

## SM-S911B (android): OCR, TextOCR scene text / scene

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · mlkit-text-recognition-v2-latin-system · system [native] | System | 150 | 0 | 69.0 [66.1, 72.4] | 105 | 22.6 | – | 131 | cer 45.5 % [38.9 %, 53.9 %] |  |

## iPhone 17 (ios): Vision, ObjectNet classification / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-classify-image-system · system [native] | System | 1000 | 0 | 22.0 [21.9, 22.3] | 41.2 | 8.04 | – | 126 | top1 1.2 % [0.5 %, 2.1 %] |  |

## iPhone 17 (ios): Vision, COCO detection / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · coreml [onnx] | S | 500 | 0 | 69.6 [69.2, 70.2] | 75.7 | 6.13 | – | 436 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · coreml [onnx] | S | 500 | 0 | 85.5 [85.1, 86.0] | 91.0 | 6.00 | – | 1369 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| onnxruntime-react-native 1.24.3 · yolo26n-640-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 99.0 [98.5, 99.6] | 107 | 6.73 | – | 441 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · cpu [onnx] | S | 500 | 0 | 109 [108, 109] | 115 | 7.51 | – | 405 | mAP 43.0 % [42.1 %, 47.0 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · cpu [onnx] | S | 500 | 0 | 147 [147, 148] | 154 | 7.43 | – | 405 | mAP 43.7 % [42.8 %, 47.7 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-int8 · coreml [onnx] | S | 500 | 0 | 159 [158, 160] | 175 | 14.9 | – | 940 | mAP 43.0 % [42.1 %, 47.0 %] |  |
| react-native-fast-tflite 3.0.1 · yolo26n-640-litert-fp32 · coreml [onnx] | S | 500 | 0 | 203 [202, 204] | 214 | 13.3 | – | 947 | mAP 43.5 % [42.7 %, 47.5 %] |  |
| onnxruntime-react-native 1.24.3 · rfdetr-nano-onnx-fp32 · cpu [onnx] | S | 500 | 0 | 224 [223, 224] | 232 | 10.1 | – | 460 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · coreml [onnx] | S | 500 | 0 | 523 [522, 523] | 544 | 10.6 | – | 718 | mAP 42.9 % [41.3 %, 46.9 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · coreml [onnx] | S | 500 | 0 | 524 [523, 525] | 544 | 10.4 | – | 673 | mAP 50.4 % [49.4 %, 54.2 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp16 · cpu [onnx] | S | 500 | 0 | 527 [526, 528] | 545 | 13.7 | – | 456 | mAP 44.0 % [42.6 %, 47.8 %] |  |
| react-native-fast-tflite 3.0.1 · rfdetr-nano-litert-fp32 · cpu [onnx] | S | 500 | 0 | 530 [529, 530] | 546 | 11.8 | – | 409 | mAP 50.4 % [49.4 %, 54.2 %] |  |

## iPhone 17 (ios): Vision, Open Images faces / all

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · cpu [native] | S | 300 | 0 | 5.71 [5.56, 5.86] | 7.43 | 1.20 | – | 86.0 | AP50 38.1 % [32.5 %, 44.4 %] |  |
| expo-ai-kit 0.18.2 · apple-vision-face-rectangles-system · system [native] | System | 300 | 0 | 6.85 [6.67, 7.08] | 9.21 | 2.02 | – | 84.4 | AP50 54.1 % [47.5 %, 60.5 %] |  |
| mediapipe 1.2.2 · blazeface-short-range-mediapipe-fp16 · gpu [native] | S | 300 | 0 | 7.64 [7.55, 7.71] | 10.2 | 1.11 | – | 328 | AP50 41.3 % [35.5 %, 48.1 %] |  |

## iPhone 17 (ios): OCR, DocLayNet pages / document

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-text-recognition-system · system [native] | System | 150 | 0 | 584 [521, 666] | 968 | 405 | – | 183 | cer 14.7 % [11.9 %, 17.8 %] |  |

## iPhone 17 (ios): OCR, TextOCR scene text / scene

| System | Size | n | Fail % | e2eMs median [95 % CI] | p90 | IQR | load warm ms | mem MB max(peak, loaded) | Quality [95 % CI] | Flags |
|---|---|---|---|---|---|---|---|---|---|---|
| expo-ai-kit 0.18.2 · apple-vision-text-recognition-system · system [native] | System | 150 | 0 | 87.5 [82.6, 95.2] | 199 | 50.0 | – | 135 | cer 36.5 % [27.8 %, 47.7 %] |  |
