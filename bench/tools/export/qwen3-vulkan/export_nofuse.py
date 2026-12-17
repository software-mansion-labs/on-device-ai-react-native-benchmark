# Qwen3 Vulkan export without the et_vk.rms_norm fusion: the Vulkan runtime bundled in RNE 0.11.0 has no such op,
# so RMSNorm stays as mean / rsqrt / mul, which that runtime does have.
import sys
import executorch.backends.vulkan.patterns as P
from executorch.backends.vulkan.patterns.pattern_registry import fusable_patterns
fusable_patterns.pop('rms_norm')
from executorch.extension.llm.export.export_llm import main
sys.argv = ['export_llm', '--config', 'qwen3_vulkan_8da4w_nofuse.yaml']
main()
