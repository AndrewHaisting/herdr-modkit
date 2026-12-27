// What model an agent runs and how hard it thinks, from its transcript. Pure, so test/ can run it.

// Put the variant first, e.g. "gpt-6.3-astra" -> "astra-6.3".
export function modelName(id) {
  const named = /(?:^|\/)(?:gpt|gemini)-(\d+(?:\.\d+)*)-([a-z][a-z0-9-]*)$/i.exec(id);
  if (named) return named[2] + "-" + named[1];
  const claude = /(?:^|[./])claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id);
  return claude ? `${claude[1]}-${claude[2]}${claude[3] ? `.${claude[3]}` : ""}` : id;
}

// { model, effort } from a line of an agent's log: Claude Code's "assistant", Codex's
// "turn_context", Antigravity's "PLANNER_RESPONSE" or the sidebar's OpenCode query. Null when
// it has no model (a compaction); effort is null when it isn't recorded.
export function modelInfo(line) {
  try {
    const o = JSON.parse(line);
    const from = o.type === "assistant" ? { model: o.message?.model, effort: o.effort }
      : o.type === "turn_context" ? o.payload
      : o.type === "PLANNER_RESPONSE" || o.opencode ? { model: o.model } : null;
    if (typeof from?.model !== "string" || !from.model) return null;
    return { model: from.model, effort: typeof from.effort === "string" && from.effort ? from.effort : null };
  } catch { return null; }
}

export function modelLabel(info) {
  if (!info) return "";
  // Antigravity can include the effort in the model id.
  const embedded = /-(minimal|low|medium|high|xhigh)$/i.exec(info.model);
  const id = embedded ? info.model.slice(0, embedded.index) : info.model;
  return [modelName(id), info.effort || embedded?.[1]].filter(Boolean).join("-");
}

// What to show after a look at an agent. Without a model in its log (just compacted, log not
// found) the last one stays, but only for the same session: a new one may run another model.
export function nextModel(last, { kind, pid, session, info }) {
  const same = Boolean(last) && last.kind === kind && last.pid === pid
    && (!session || !last.session || last.session === session);
  const { model, effort } = info ?? (same ? last : {});
  return model ? { model, effort, kind, pid, session: session || (same ? last.session : "") } : null;
}
