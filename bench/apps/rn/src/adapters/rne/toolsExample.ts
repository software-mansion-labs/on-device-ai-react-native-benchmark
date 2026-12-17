// Copied from the react-native-executorch example app (software-mansion/react-native-executorch, MIT),
// file apps/nlp/constants/llm.ts at tag v0.11.0 (182f231): the Qwen tool-call parser and its stop pattern, unchanged.
// The library itself ships no parser (`toolOpts.parseToolCalls` comes from the app); this is the one its example uses.
import type { llm } from 'react-native-executorch';

export const QWEN_TOOL_STOP_REGEX = /(?:<\/tool_call>|<\|im_end\|>)/;

export function parseQwenToolCalls(text: string): llm.ToolParserResult | undefined {
  const callRegex = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;
  const toolCalls: llm.ToolCall[] = [];
  let match;

  while ((match = callRegex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1]!);
      if (parsed && typeof parsed.name === 'string') {
        let args = parsed.arguments ?? {};
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args);
          } catch {
            args = {};
          }
        }
        toolCalls.push({
          type: 'function',
          function: {
            name: parsed.name,
            arguments: typeof args === 'object' && args !== null ? args : {},
          },
        });
      }
    } catch {
      // Ignore invalid JSON
    }
  }

  if (toolCalls.length === 0) return undefined;
  const textContent = text
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '')
    .replace(/<\|im_end\|>/g, '')
    .trim();
  return { toolCalls, textContent: textContent || undefined };
}

// Hammer 2.1 (same file, same tag): the model answers with a JSON list of calls, bare or in a code block.
export const HAMMER_TOOL_STOP_REGEX = /(?:<\|im_end\|>)/;

export function parseHammerToolCalls(text: string): llm.ToolParserResult | undefined {
  const jsonMatch =
    text.match(/```(?:json)?\s*([\s\S]*?)\s*```/) ??
    text.match(/\[\s*\{[\s\S]*\}\s*\]/) ??
    text.match(/\[\s*\]/);
  const jsonStr = jsonMatch ? (jsonMatch[1] ?? jsonMatch[0]) : text.trim();

  try {
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed) && parsed.length === 0) {
      const textContent = text.replace(jsonMatch ? jsonMatch[0] : jsonStr, '').trim();
      return { toolCalls: [], textContent: textContent || undefined };
    }
    if (!Array.isArray(parsed) || parsed.length === 0) return undefined;

    const toolCalls: llm.ToolCall[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof item.name === 'string') {
        toolCalls.push({
          type: 'function',
          function: {
            name: item.name,
            arguments: item.arguments && typeof item.arguments === 'object' ? item.arguments : {},
          },
        });
      }
    }

    if (toolCalls.length === 0) return undefined;
    const textContent = text.replace(jsonMatch ? jsonMatch[0] : jsonStr, '').trim();
    return { toolCalls, textContent: textContent || undefined };
  } catch {
    return undefined;
  }
}
