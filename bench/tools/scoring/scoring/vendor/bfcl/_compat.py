"""Stand-ins for the bfcl_eval modules that ast_checker.py imports (BENCH, C5).

`MODEL_CONFIG_MAPPING[model].underscore_to_dot` decides whether a dotted function name ("math.factorial") is
expected as "math_factorial" in the model output. Upstream keys this by model; we key it by the two pseudo model
names "bench-dot" (names kept as is) and "bench-underscore" (adapter rewrote "." to "_").
Only Python test categories (simple, multiple) are scored, so the Java/JS converters raise if ever reached.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class _ModelConfig:
    underscore_to_dot: bool


MODEL_CONFIG_MAPPING = {
    "bench-dot": _ModelConfig(underscore_to_dot=False),
    "bench-underscore": _ModelConfig(underscore_to_dot=True),
}

JAVA_TYPE_CONVERSION: dict = {}
JS_TYPE_CONVERSION: dict = {}


def java_type_converter(*_a, **_k):  # pragma: no cover
    raise NotImplementedError("Java categories are not part of the bench BFCL subset")


def js_type_converter(*_a, **_k):  # pragma: no cover
    raise NotImplementedError("JavaScript categories are not part of the bench BFCL subset")
