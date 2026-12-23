// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// Keep raw thread IDs for session lookup, never as the provisional label.
// This only filters native titles. Explicit names are preserved separately.
function codexPlaceholder(title) {
  return /^[^\p{L}\p{N}]*(?:codex\s*(?:[|:·–—-]\s*)?)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\s*\|.*)?$/iu.test(title);
}

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
export function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? (lead?.mod && lead.title || "Terminal");
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  if (/codex/i.test([lead.app, lead.program.key, prog].join(" ")) && codexPlaceholder(live))
    return tab.named && tab.name !== prog ? base : "Codex";
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export function paneTitle(tab, lead, pane) {
  const title = label(tab, lead);
  const detail = pane.name || (pane.mod && pane.title);
  return detail && detail !== title ? title + " · " + detail : title;
}
