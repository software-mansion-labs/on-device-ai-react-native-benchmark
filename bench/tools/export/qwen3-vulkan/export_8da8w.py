# Qwen3 1.7B, XNNPACK, 8-bit weights (8da8w, per-channel): the quantizer supports the mode, the config validation
# of ExecuTorch 1.4.1 does not list it, so it is added to the allowed list before export_llm runs.
import sys
from executorch.extension.llm.export.config.llm_config import QuantizationConfig
QuantizationConfig.QMODE_OPTIONS.append('8da8w')
from executorch.extension.llm.export.export_llm import main
sys.argv = ['export_llm', '--config', 'qwen3_xnnpack_8da8w.yaml']
main()
