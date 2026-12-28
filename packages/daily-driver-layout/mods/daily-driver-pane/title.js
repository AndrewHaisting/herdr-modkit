const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

// Keep raw thread IDs for session lookup, never as the provisional label.
// This only filters native titles. Explicit names are preserved separately.
function codexPlaceholder(title) {
  return /^[^\p{L}\p{N}]*(?:codex\s*(?:[|:·–—-]\s*)?)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\s*\|.*)?$/iu.test(title);
}

export function paneTitle(pane) {
  if (pane.name) return pane.name;
  const prog = pane.program?.name;
  if (!pane.program?.agent) return prog || (pane.mod && pane.title) || "Terminal";
  const live = clean(pane.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((pane.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== pane.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== pane.program.key;
  if (/codex/i.test([pane.app, pane.program.key, prog].join(" ")) && codexPlaceholder(live)) return "Codex";
  if (telling) return live;
  return prog || "Terminal";
}
