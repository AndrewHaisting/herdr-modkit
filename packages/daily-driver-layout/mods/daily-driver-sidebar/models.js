// What model an agent runs and how hard it thinks, from its transcript. Pure, so test/ can run it.

// "claude-opus-5-6" -> "opus-5.6"; anything else, like "gpt-6.3-astra", as written.
export function modelName(id) {
  const claude = /(?:^|[./])claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id);
  return claude ? `${claude[1]}-${claude[2]}${claude[3] ? `.${claude[3]}` : ""}` : id;
}

// { model, effort } from a Claude Code "assistant" or Codex "turn_context" line. Null when the
// line has no model (a compaction, another provider); effort is null when it isn't recorded.
export function modelInfo(line) {
  try {
    const o = JSON.parse(line);
    const from = o.type === "assistant" ? { model: o.message?.model, effort: o.effort }
      : o.type === "turn_context" ? o.payload : null;
    if (typeof from?.model !== "string" || !from.model) return null;
    return { model: from.model, effort: typeof from.effort === "string" && from.effort ? from.effort : null };
  } catch { return null; }
}

// "opus-5.6-medium"
export const modelLabel = (info) => (info ? [modelName(info.model), info.effort].filter(Boolean).join("-") : "");
