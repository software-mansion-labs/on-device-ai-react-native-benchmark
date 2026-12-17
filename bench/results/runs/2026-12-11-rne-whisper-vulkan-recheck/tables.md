
## Vulkan fp16

| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |
|---|---|---|---|---|---|---|---|
| FLEURS, as recorded | test | 200 | 55.9 % | 10.0 % | -45.9 pp (-54.6 to -38.0) | 66 / 0 | 0 / 0 |

FLEURS as recorded by clip peak level:

| Peak | Clips | Old WER | New WER | Annotation-only old / new |
|---|---|---|---|---|
| peak < 0.005 | 44 | 100.0 % | 11.3 % | 43 / 0 |
| 0.005-0.02 | 89 | 66.7 % | 9.4 % | 23 / 0 |
| >= 0.02 | 67 | 12.9 % | 9.9 % | 0 / 0 |

| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |
|---|---|---|---|---|---|---|---|
| FLEURS, peak 0.5 | test | 200 | 10.5 % | 9.6 % | -0.8 pp (-1.5 to -0.2) | 0 / 0 | 0 / 0 |
| LibriSpeech, as is | test-clean | 200 | 4.4 % | 4.3 % | -0.1 pp (-0.5 to +0.4) | 0 / 0 | 0 / 0 |
| LibriSpeech, as is | test-other | 200 | 10.4 % | 9.7 % | -0.8 pp (-1.9 to +0.1) | 0 / 0 | 0 / 0 |
| LibriSpeech, peak 0.5 | test-clean | 200 | 4.4 % | 4.3 % | -0.1 pp (-0.6 to +0.3) | 0 / 0 | 0 / 0 |
| LibriSpeech, peak 0.5 | test-other | 200 | 10.4 % | 9.6 % | -0.8 pp (-1.8 to +0.1) | 0 / 0 | 0 / 0 |

| Plan | Results | Failed | File sha256 | Median RTF | Cold load | Peak memory | Thermal |
|---|---|---|---|---|---|---|---|
| fleurs-old | 200 | 0 | 5e0bd3d8 | 0.068 | 1371 ms | 868 MB | none -> none |
| fleurs-new | 200 | 0 | 228f5790 | 0.079 | 907 ms | 837 MB | none -> none |
| gain-old | 200 | 0 | 5e0bd3d8 | 0.080 | 1434 ms | 884 MB | none -> none |
| gain-new | 200 | 0 | 228f5790 | 0.079 | 1747 ms | 856 MB | none -> light |
| ls-old | 400 | 0 | 5e0bd3d8 | 0.124 | 827 ms | 885 MB | none -> none |
| ls-new | 400 | 0 | 228f5790 | 0.125 | 1473 ms | 867 MB | none -> none |
| lsgain-vulkan-old | 400 | 0 | 5e0bd3d8 | 0.138 | 1478 ms | 864 MB | none -> light |
| lsgain-vulkan-new | 400 | 0 | 228f5790 | 0.132 | 1571 ms | 840 MB | none -> light |

## Vulkan int8

| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |
|---|---|---|---|---|---|---|---|
| FLEURS, as recorded | test | 200 | 56.1 % | 9.6 % | -46.6 pp (-55.4 to -38.6) | 67 / 0 | 0 / 0 |

FLEURS as recorded by clip peak level:

| Peak | Clips | Old WER | New WER | Annotation-only old / new |
|---|---|---|---|---|
| peak < 0.005 | 44 | 100.0 % | 10.3 % | 43 / 0 |
| 0.005-0.02 | 89 | 67.6 % | 9.2 % | 24 / 0 |
| >= 0.02 | 67 | 12.5 % | 9.6 % | 0 / 0 |

| Set | Subset | Clips | Old WER | New WER | New - old (95 % CI) | Annotation-only old / new | Failed old / new |
|---|---|---|---|---|---|---|---|
| FLEURS, peak 0.5 | test | 200 | 10.5 % | 9.5 % | -1.0 pp (-1.6 to -0.4) | 0 / 0 | 0 / 0 |
| LibriSpeech, as is | test-clean | 200 | 4.5 % | 4.3 % | -0.2 pp (-0.6 to +0.2) | 0 / 0 | 0 / 0 |
| LibriSpeech, as is | test-other | 200 | 10.7 % | 9.9 % | -0.8 pp (-2.0 to +0.2) | 0 / 0 | 0 / 0 |
| LibriSpeech, peak 0.5 | test-clean | 200 | 4.6 % | 4.4 % | -0.2 pp (-0.7 to +0.2) | 0 / 0 | 0 / 0 |
| LibriSpeech, peak 0.5 | test-other | 200 | 10.6 % | 9.6 % | -1.0 pp (-2.2 to -0.1) | 0 / 0 | 0 / 0 |

| Plan | Results | Failed | File sha256 | Median RTF | Cold load | Peak memory | Thermal |
|---|---|---|---|---|---|---|---|
| int8-fleurs-old | 200 | 0 | 08fb58b1 | 0.060 | 1070 ms | 732 MB | none -> light |
| int8-fleurs-new | 200 | 0 | 2c3b5a55 | 0.068 | 588 ms | 696 MB | none -> none |
| int8-gain-old | 200 | 0 | 08fb58b1 | 0.068 | 1065 ms | 743 MB | none -> light |
| int8-gain-new | 200 | 0 | 2c3b5a55 | 0.069 | 867 ms | 712 MB | none -> none |
| int8-ls-old | 400 | 0 | 08fb58b1 | 0.100 | 962 ms | 760 MB | none -> none |
| int8-ls-new | 400 | 0 | 2c3b5a55 | 0.106 | 849 ms | 721 MB | none -> none |
| int8-lsgain-old | 400 | 0 | 08fb58b1 | 0.107 | 1045 ms | 754 MB | none -> none |
| int8-lsgain-new | 400 | 0 | 2c3b5a55 | 0.107 | 566 ms | 713 MB | none -> none |
