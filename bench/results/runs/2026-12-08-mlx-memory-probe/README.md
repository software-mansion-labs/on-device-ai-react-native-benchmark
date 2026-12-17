# Memory probe: Qwen3 1.7B on MLX, react-native-executorch 1.0.0, iPhone 17

Two plans of 40 inputs each (MLX int4 export `-v100`, and the XNNPACK 8da4w file as a control), adapter
`react-native-executorch/llm`, greedy, a fresh chat session for every input, app build `1207x`. Peak memory is
`phys_footprint` above nothing (absolute), read per result.

Blocks: `b1` eight prompts of the same length that differ in one word; `b2` eight prompts of growing length;
`b3` the `b2` prompts again in reverse order; `b4` the `b1` prompts again; `b5` the first prompt with 48, 96, 144 and
192 new tokens instead of 24; `b6` four prompts of lengths not seen before.

Result on MLX: memory rises with every input length seen for the first time (`b2`: 1.18 to 2.63 GB, the step grows
with the length, 84 to 272 MB) and with every new output length (`b5`: 14 to 82 MB per step), does not rise for a
different text of a known length (`b1` after its first two inputs) or for lengths seen before (`b3`, `b4`: 16 inputs,
0 MB), and rises again for new lengths (`b6`). After `unload` 3.30 GB stay allocated. On XNNPACK the same plan is flat
at 2.2 GB. The same adapter on 0.11.0 and 0.11.1 stays at 1.2 to 1.3 GB over 100 distinct cases per plan.
