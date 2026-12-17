"""Prepare the RF-DETR Nano ONNX (onnx-community/rfdetr_nano-ONNX, transformers.js export) for onnx2tf.

1. Fix the dynamic input `pixel_values` to 1x3x384x384 and fold the shape subgraphs with onnxslim. Without this
   onnx2tf fails at `.../embeddings/Reshape_1` (shape computed at runtime from Shape ops, output rank unknown) and at
   `.../embeddings/Resize` (position-embedding interpolation, scales computed at runtime).
2. Rewrite every Slice whose input has rank > 5 (the deformable cross-attention reference points,
   [1,300,1,1,1,4] sliced on the last axis) into Reshape(rank 2) -> Slice -> Reshape(back). TFLite STRIDED_SLICE
   supports at most 5-D, so onnx2tf otherwise emits a Flex (Select TF) `FlexStridedSlice` op.
   (The other Flex op, `FlexErf` from the exact GELU, is handled by onnx2tf `-rtpo Erf`.)

Usage (venv .venv-litert):
  .venv-litert/bin/python -I rfdetr_static.py <model.onnx> <out-static.onnx>
"""
import sys

import numpy as np
import onnx
import onnxslim
from onnx import helper, numpy_helper, shape_inference


def main(src, dst):
    m = onnxslim.slim(onnx.load(src), input_shapes=["pixel_values:1,3,384,384"])
    m = shape_inference.infer_shapes(m)
    shapes = {v.name: [d.dim_value for d in v.type.tensor_type.shape.dim] for v in list(m.graph.value_info) + list(m.graph.input) + list(m.graph.output)}
    init = {i.name: numpy_helper.to_array(i) for i in m.graph.initializer}
    nodes, patched = [], 0
    for n in m.graph.node:
        sh = shapes.get(n.input[0]) if n.op_type == "Slice" else None
        if not sh or len(sh) <= 5 or 0 in sh:
            nodes.append(n)
            continue
        starts, ends = init[n.input[1]].tolist(), init[n.input[2]].tolist()
        axes = init[n.input[3]].tolist() if len(n.input) > 3 and n.input[3] else list(range(len(starts)))
        steps = init[n.input[4]].tolist() if len(n.input) > 4 and n.input[4] else [1] * len(starts)
        assert axes in ([len(sh) - 1], [-1]) and steps == [1], f"unsupported Slice {n.name}: axes {axes} steps {steps}"
        last = sh[-1]
        s, e = starts[0], min(ends[0], last)
        out_shape = sh[:-1] + [e - s]
        p = f"{n.name}_r2"
        consts = {
            f"{p}_shape_in": np.array([int(np.prod(sh[:-1])), last], np.int64),
            f"{p}_starts": np.array([s], np.int64), f"{p}_ends": np.array([e], np.int64), f"{p}_axes": np.array([1], np.int64),
            f"{p}_shape_out": np.array(out_shape, np.int64),
        }
        for k, v in consts.items():
            m.graph.initializer.append(numpy_helper.from_array(v, k))
        nodes += [
            helper.make_node("Reshape", [n.input[0], f"{p}_shape_in"], [f"{p}_in"], name=f"{p}_reshape_in"),
            helper.make_node("Slice", [f"{p}_in", f"{p}_starts", f"{p}_ends", f"{p}_axes"], [f"{p}_sliced"], name=f"{p}_slice"),
            helper.make_node("Reshape", [f"{p}_sliced", f"{p}_shape_out"], [n.output[0]], name=f"{p}_reshape_out"),
        ]
        patched += 1
        print(f"patched {n.name}: {sh} [{s}:{e}] on the last axis -> rank 2")
    del m.graph.node[:]
    m.graph.node.extend(nodes)
    onnx.checker.check_model(m)
    onnx.save(m, dst)
    print(f"saved {dst}: {len(m.graph.node)} nodes, {patched} Slice nodes patched")


if __name__ == "__main__":
    main(*sys.argv[1:3])
