// OpenSpec viewer: shows an OpenSpec change (proposal, design, delta specs,
// tasks) or any Markdown file, rendered, beside the agent that wrote it.
// Select text to leave review comments, then send them all to the agent.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView, TextareaState, Textarea, ScrollHandle } from "gpui-base";
import {
  props, theme, settings, shared, setShared, nextCommand, readTextFile, writeTextFile,
  watchFolder, exec, hc, panes, agents, terminals, focused, checking, notify, run,
} from "herdr";
import {
  changeDirOf, openspecRootOf, basename, dirname, resolvePath, changeName, isArchived,
  classifyChange, looksLikeSpec, parseSpec, opCounts, parseTasks, toggleTaskLine,
  anchorComment, reviewMessage, relToRepo,
} from "./parse.js";
import { diskStage, liveStage } from "./stage.js";

const MOD = "cellar-openspec-gui";
const OPS = {
  ADDED: { label: "ADDED", color: (t) => t.ansi2 },
  MODIFIED: { label: "MODIFIED", color: (t) => t.ansi3 },
  REMOVED: { label: "REMOVED", color: (t) => t.ansi1 },
  RENAMED: { label: "RENAMED", color: (t) => t.ansi4 },
};

// Stage pill colours, by diskStage id.
const STAGE_COLORS = {
  drafting: (t) => t.muted,
  ready: (t) => t.accent,
  applying: (t) => t.accent,
  implemented: (t) => t.ansi2,
  archived: (t) => t.muted,
};

// "#rrggbb" + alpha, for tints. Leaves other color forms alone.
const tint = (c, a) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c + a : c);

export default class OpenSpecViewer extends View {
  init(_p, cx) {
    const p = props() ?? {};
    // As a layout panel ({panel: true}) there's one viewer for the window: it
    // follows the focused tab's repo instead of staying with one tab.
    this.follow = Boolean(p?.panel);
    this.followKey = null;   // focused tab + cwd last seen, see followFocus()
    this.followGen = 0;
    this.repoRoot = null;    // repo the panel is showing
    this.tabId = this.follow ? null : p?.tab ?? focused()?.tab ?? null;
    this.target = this.follow ? null : this.savedTarget() ?? (p?.path ? { ...p } : null);
    this.data = null;        // what's shown, see load()
    this.error = null;
    this.view = null;        // selected tab: proposal | design | specs | tasks | other:<rel> | file
    this.capFilter = null;   // one capability in the Specs tab, or null for all
    this.folded = new Set(); // folded scenario keys
    this.pending = null;     // a selection waiting for a comment
    this.showComments = false;
    this.scroll = ScrollHandle.new();
    this.watchGen = 0;
    this.watch = null;
    this.seenNonce = shared(`${MOD}.request`)?.nonce ?? null;

    this.composer = TextareaState.new({ placeholder: "Comment on the selection…", rows: 2 });
    this.composer.set_auto_grow(2, 6);
    this.composer.on("submit", (_e, cx) => { this.addComment(); cx.notify(); });

    if (checking()) return;
    if (this.follow) this.followFocus(cx);
    else this.open(this.target, cx, p?.path ? undefined : "keep");

    // A Cmd-click in this tab while we're open: switch to that file.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c !== "open") continue;
        const r = shared(`${MOD}.request`);
        if (!r || r.nonce === this.seenNonce) continue;
        if (this.follow ? r.to !== "panel" : r.to === "panel" || (this.tabId && r.tab !== this.tabId)) continue;
        this.seenNonce = r.nonce;
        this.open(r, cx);
        cx.notify();
      }
    });
  }

  close() {
    this.watch?.cancel();
    this.composer.release();
  }

  // ---- where we are -------------------------------------------------------

  savedTarget() {
    try { return JSON.parse(localStorage.getItem("target") ?? "null"); } catch { return null; }
  }

  /** The panel's last target per repo root. */
  savedTargets() {
    try {
      const all = JSON.parse(localStorage.getItem("targets") ?? "{}");
      return all && typeof all === "object" && !Array.isArray(all) ? all : {};
    } catch { return {}; }
  }

  saveTarget() {
    try {
      if (!this.follow) { localStorage.setItem("target", JSON.stringify(this.target)); return; }
      if (!this.repoRoot) return;
      const all = this.savedTargets();
      if (this.target) all[this.repoRoot] = this.target;
      else delete all[this.repoRoot];
      localStorage.setItem("targets", JSON.stringify(all));
    } catch {}
  }

  /** Panel only: when the focused tab or its folder changes, find its repo.
   *  A different repo shows what was last open there, else its picker. */
  followFocus(cx) {
    const f = focused();
    if (!f?.tab) return;
    const cwd = f.cwd ?? panes().find((p) => p.tab === f.tab && p.cwd)?.cwd ?? null;
    const key = `${f.tab}\0${cwd ?? ""}`;
    if (key === this.followKey) return;
    this.followKey = key;
    this.tabId = f.tab;
    if (!cwd) return;
    const gen = ++this.followGen;
    cx.spawn(async (cx) => {
      const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd }).catch(() => null);
      if (gen !== this.followGen) return;
      const root = r?.code === 0 ? r.stdout.trim() : cwd;
      if (root === this.repoRoot) return;
      this.repoRoot = root;
      this.pickerRoot = root;
      this.target = null; // don't carry the old repo's terminal or line over
      this.open(this.savedTargets()[root] ?? null, cx);
      cx.notify();
    });
  }

  /** Shows a target ({path, change, terminal, line}); null shows the picker. */
  open(target, cx, keepView) {
    const prev = this.target;
    this.watch?.cancel();
    if (!target && prev && !this.follow) this.pickerRoot = openspecRootOf(prev.change ?? prev.path) ?? this.pickerRoot;
    this.target = target ? { ...prev, ...target, change: target.change ?? changeDirOf(target.path ?? "") } : null;
    if (this.target && prev && this.target.terminal == null) this.target.terminal = prev.terminal;
    this.saveTarget();
    this.pending = null;
    this.capFilter = null;
    if (keepView !== "keep") this.view = null;
    this.data = null;
    this.error = null;
    const gen = ++this.watchGen;
    cx.spawn(async (cx) => {
      await this.load();
      if (gen !== this.watchGen) return;
      this.scroll.scroll_to_item(0);
      cx.notify();
      this.watchLoop(gen, cx);
    });
  }

  async watchLoop(gen, cx) {
    const dir = this.watchDir();
    if (!dir) return;
    for (;;) {
      this.watch?.cancel();
      let w;
      try { w = watchFolder(dir); this.watch = w; await w; } catch { return; }
      if (gen !== this.watchGen) return;
      const before = this.fingerprint;
      await this.load();
      if (gen !== this.watchGen) return;
      if (this.fingerprint !== before) cx.notify();
    }
  }

  watchDir() {
    const t = this.target;
    if (!t) return this.pickerRoot ? `${this.pickerRoot}/openspec/changes` : null;
    return t.change ?? dirname(t.path);
  }

  // ---- reading files ------------------------------------------------------

  async load() {
    try {
      const t = this.target;
      if (!t) return await this.loadPicker();
      if (t.change) {
        const r = await exec("find", [t.change, "-type", "f", "(", "-name", "*.md", "-o", "-name", "*.markdown", ")"]);
        const paths = r.stdout.split("\n").filter(Boolean).sort();
        const files = [];
        for (const path of paths) files.push({ path, text: (await readTextFile(path)) ?? "" });
        const c = classifyChange(t.change, files);
        this.data = { kind: "change", ...c, tasksDoc: c.tasks ? parseTasks(c.tasks.text) : null };
        this.fingerprint = files.map((f) => f.path + "\0" + f.text).join("\0");
        if (!files.length) this.error = "This change has no Markdown files yet.";
      } else {
        const text = await readTextFile(t.path);
        if (text == null) { this.error = `Can't read ${t.path}`; this.data = null; return; }
        this.data = { kind: "file", file: { path: t.path, text } };
        this.fingerprint = text;
      }
      this.error = null;
    } catch (e) {
      this.error = String(e?.message ?? e);
    }
  }

  async loadPicker() {
    if (!this.pickerRoot) {
      const tab = this.tabId;
      const cwd = panes().find((p) => p.tab === tab && p.cwd)?.cwd ?? focused()?.cwd ?? null;
      if (cwd) {
        const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd }).catch(() => null);
        this.pickerRoot = r?.code === 0 ? r.stdout.trim() : cwd;
      }
    }
    const root = this.pickerRoot;
    this.data = { kind: "picker", root, active: [], archived: [] };
    if (!root) return;
    const r = await exec("find", [`${root}/openspec/changes`, "-mindepth", "1", "-maxdepth", "2", "-type", "d"]).catch(() => null);
    const dirs = (r?.stdout ?? "").split("\n").filter(Boolean).map((d) => changeDirOf(d)).filter(Boolean);
    const uniq = [...new Set(dirs)].sort();
    this.data.active = uniq.filter((d) => !isArchived(d));
    this.data.archived = uniq.filter((d) => isArchived(d)).reverse();
    this.fingerprint = uniq.join("\n");
  }

  // ---- comments -----------------------------------------------------------

  commentsKey() {
    const t = this.target;
    return t ? `${MOD}.comments:${t.change ?? t.path}` : null;
  }
  comments() {
    const k = this.commentsKey();
    return (k && shared(k)) || [];
  }
  setComments(list) {
    const k = this.commentsKey();
    if (k) setShared(k, list.length ? list : null);
  }

  addComment() {
    const note = this.composer.value().trim();
    if (!this.pending || !note) return;
    const p = this.pending;
    this.setComments([...this.comments(), { id: `${Date.now()}`, ...p, note }]);
    this.pending = null;
    this.composer.set_value("");
    this.composer.blur();
    this.showComments = true;
  }

  removeComment(id) {
    this.setComments(this.comments().filter((c) => c.id !== id));
  }

  agentTerminal() {
    const want = this.target?.terminal;
    const live = new Set(terminals().map((t) => t.address));
    if (want && live.has(want)) return want;
    const a = agents().find((a) => a.tab === this.tabId) ?? null;
    return a?.address ?? null;
  }

  /** The OpenSpec workflow the review agent is running on this change, from
   *  its terminal's labels: { agent, stage, word }, or null. */
  liveAgentStage() {
    const term = this.agentTerminal();
    if (!term) return null;
    const live = liveStage(terminals().find((x) => x.address === term)?.labels, this.target?.change);
    if (!live) return null;
    // "Claude Code" → "Claude": the subtitle row is short.
    const name = agents().find((a) => a.address === term)?.program?.name ?? "Agent";
    return { ...live, agent: name.split(/\s+/)[0] };
  }

  async sendComments(cx) {
    const list = this.comments();
    const term = this.agentTerminal();
    if (!list.length || !term) return;
    const text = reviewMessage(this.target, list);
    const r = await hc(["send", term, text]);
    if (r.code === 0) {
      this.setComments([]);
      this.showComments = false;
      notify({ title: "Review sent", body: `${list.length} comment${list.length === 1 ? "" : "s"} sent to ${term}`, level: "info" });
      run("pane.focus", { terminal: term });
    } else {
      notify({ title: "Couldn't send review", body: (r.stderr || r.stdout).trim(), level: "error" });
    }
    cx.notify();
  }

  // ---- tasks --------------------------------------------------------------

  toggleTask(item, cx) {
    const f = this.data?.tasks;
    if (!f) return;
    const next = toggleTaskLine(f.text, item.line);
    if (next == null) return;
    cx.spawn(async (cx) => {
      try {
        await writeTextFile(f.path, next, f.text);
      } catch (e) {
        notify({ title: "tasks.md changed", body: "It was edited meanwhile; try again.", level: "warning" });
      }
      await this.load();
      cx.notify();
    });
  }

  // ---- rendering ----------------------------------------------------------

  render(cx) {
    const t = theme();
    const fs = Number(settings().ui_font_size ?? 13);
    this.fs = fs;
    if (this.follow && !checking()) this.followFocus(cx);
    const root = v_flex().id("osv").size_full().min_h(0).bg(t.surface).text_color(t.foreground).text_size(fs);
    if (!this.target) return root.child(this.header(t)).child(this.body(t, () => this.picker(t)));
    return root
      .child(this.header(t))
      .child(this.body(t, () => this.content(t)))
      .when(this.showComments && this.comments().length > 0, (el) => el.child(this.drawer(t)))
      .when(Boolean(this.pending), (el) => el.child(this.composerBar(t)));
  }

  body(t, make) {
    let inner;
    if (this.error) inner = [div().p(18).text_color(t.muted).child(this.error)];
    else if (!this.data) inner = [div().p(18).text_color(t.dim).child("Loading…")];
    else inner = make();
    return v_flex().id("osv-scroll").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll)
      .child(v_flex().w_full().px(18).pt(14).pb(28).gap(12).children(inner));
  }

  button(t, id, label, onClick, opts = {}) {
    const primary = opts.primary;
    return h_flex().id(id).h(26).px(10).items_center().gap(6).rounded(7).flex_shrink_0()
      .border_1().border_color(primary ? t.solid : t.border)
      .bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground).text_size(this.fs - 1.5).font_medium()
      .when(Boolean(opts.disabled), (el) => el.opacity(0.45))
      .when(!opts.disabled, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click(onClick))
      .when(Boolean(opts.tooltip), (el) => el.tooltip(opts.tooltip))
      .child(label);
  }

  pill(t, text, color, opts = {}) {
    return div().px(6).py(1).rounded(5).flex_shrink_0().text_size(this.fs - 3).font_bold()
      .bg(tint(color, opts.solid ? "ff" : "26")).text_color(opts.solid ? t.background : color).child(text);
  }

  header(t) {
    const d = this.data;
    const tg = this.target;
    const comments = tg ? this.comments() : [];
    const title = !tg ? "OpenSpec" : tg.change ? changeName(tg.change) : basename(tg.path);
    const sub = !tg ? (this.pickerRoot ?? "") : relToRepo(tg.change ?? tg.path);
    const kind = !tg || tg.change ? "OPENSPEC" : looksLikeSpec(d?.file?.text ?? "") ? "SPEC" : "MARKDOWN";
    const isChange = Boolean(tg?.change && d?.kind === "change");
    const stage = isChange ? diskStage(tg.change, d, d.tasksDoc) : null;
    const live = isChange ? this.liveAgentStage() : null;

    // A change's stage pill stands in for the kind pill: it already says
    // OpenSpec, and narrow panes have no room for both beside the title.
    const top = h_flex().items_center().gap(8)
      .child(stage ? this.pill(t, stage.label.toUpperCase(), STAGE_COLORS[stage.id](t)) : this.pill(t, kind, t.accent))
      .child(div().flex_1().min_w(0).truncate().text_size(this.fs + 2).font_semibold().child(title))
      .when(Boolean(tg), (el) => el
        .child(this.button(t, "osv-comments", comments.length ? `Comments ${comments.length}` : "Comments",
          (_e, cx) => { this.showComments = !this.showComments; cx.notify(); },
          { disabled: !comments.length, tooltip: "Select text in the document to comment on it" }))
        .child(this.button(t, "osv-changes", "Changes", (_e, cx) => { this.open(null, cx); cx.notify(); },
          { tooltip: "Pick another change in this repo" }))
        .child(this.button(t, "osv-reveal", "Reveal", () => exec("open", ["-R", tg.path ?? tg.change]),
          { tooltip: "Show in Finder" })));

    const head = v_flex().px(18).pt(12).gap(6).border_b_1().border_color(t.border).bg(t.chrome)
      .child(top)
      .child(h_flex().items_center().gap(8).text_size(this.fs - 2)
        .child(div().flex_1().min_w(0).text_color(t.dim).truncate().child(sub))
        .when(Boolean(live), (el) => el.child(h_flex().flex_shrink_0().items_center().gap(5).text_color(t.working)
          .child(div().size(6).rounded(3).flex_none().bg(t.working).loop("opacity", { from: 0.25, to: 1, period: 1600 }))
          .child(`${live?.agent} · ${live?.word}`))));

    if (d?.kind === "change") {
      const td = d.tasksDoc;
      if (td && td.total) head.child(this.progress(t, td.done, td.total));
      head.child(this.tabs(t, d));
    } else {
      head.child(div().h(10));
    }
    return head;
  }

  progress(t, done, total) {
    const pct = Math.round((done / total) * 100);
    const color = done === total ? t.ansi2 : t.accent;
    return h_flex().items_center().gap(10).pt(2)
      .child(div().flex_1().h(6).rounded_full().bg(t.raised).overflow_hidden()
        .child(div().h_full().w(`${pct}%`).rounded_full().bg(color).transition("width", 300)))
      .child(div().text_size(this.fs - 2).text_color(t.muted).child(`${done}/${total} tasks`));
  }

  tabList(d) {
    const tabs = [];
    if (d.proposal) tabs.push({ id: "proposal", label: "Proposal", file: d.proposal });
    if (d.design) tabs.push({ id: "design", label: "Design", file: d.design });
    if (d.specs.length) tabs.push({ id: "specs", label: `Specs ${d.specs.length}` });
    if (d.tasks) tabs.push({ id: "tasks", label: d.tasksDoc?.total ? `Tasks ${d.tasksDoc.done}/${d.tasksDoc.total}` : "Tasks", file: d.tasks });
    for (const o of d.other) tabs.push({ id: `other:${o.rel}`, label: o.rel.replace(/\.md$/, ""), file: o });
    return tabs;
  }

  /** The tab to show: the chosen one, else the clicked file's, else the first. */
  currentView(d) {
    const tabs = this.tabList(d);
    if (this.view && tabs.some((x) => x.id === this.view)) return this.view;
    const p = this.target?.path;
    if (p) {
      const hit = tabs.find((x) => x.file?.path === p);
      if (hit) return (this.view = hit.id);
      const spec = d.specs.find((s) => s.path === p);
      if (spec) { this.capFilter = d.specs.length > 1 ? spec.cap : null; return (this.view = "specs"); }
    }
    return tabs[0]?.id ?? null;
  }

  tabs(t, d) {
    const cur = this.currentView(d);
    return h_flex().gap(2).mt(4).children(this.tabList(d).map((x) => {
      const on = x.id === cur;
      return div().id(`osv-tab-${x.id}`).px(10).pt(5).pb(7).cursor_pointer()
        .border_b_2().border_color(on ? t.accent : tint(t.accent, "00"))
        .text_color(on ? t.foreground : t.muted).font_medium().text_size(this.fs - 0.5)
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.view = x.id; this.scroll.scroll_to_item(0); cx.notify(); })
        .child(x.label);
    }));
  }

  // A rendered Markdown block. `key` names it for comments; `label` says
  // where it is in a review message.
  md(t, key, label, text, opts = {}) {
    const highlights = [];
    for (const c of this.comments()) {
      if (c.key !== key) continue;
      const a = anchorComment(text, c);
      if (a) highlights.push(a);
    }
    if (this.pending?.key === key) highlights.push({ start: this.pending.start, end: this.pending.end, pending: true });
    let el = TextView.markdown(`osv-md-${key}`, text).selectable(true).raw_html(false).w_full()
      .text_size(opts.size ?? this.fs).text_color(opts.color ?? t.foreground)
      .on_selection_change((s, cx) => {
        if (!s || !s.range || s.range.end <= s.range.start) return;
        this.pending = {
          key, label, start: s.range.start, end: s.range.end,
          source: text.slice(s.range.start, s.range.end), quote: s.text,
        };
        this.composer.focus();
        cx.notify();
      })
      .on_link_click((url, cx) => this.followLink(url, cx));
    for (const h of highlights) el = el.highlight_range(h.start, h.end, tint(h.pending ? t.accent : t.ansi3, h.pending ? "40" : "38"));
    return el;
  }

  followLink(url, cx) {
    if (/^https?:\/\//i.test(url)) { cx.open_url(url); return; }
    const clean = decodeURIComponent(url.replace(/^file:\/\//, "").replace(/#.*$/, ""));
    if (!clean) return;
    const base = this.data?.kind === "change" ? this.currentFile()?.path : this.target?.path;
    const path = resolvePath(dirname(base ?? this.target?.change ?? "/"), clean);
    if (/\.(md|markdown)$/i.test(path) || changeDirOf(path) === path) { this.open({ path }, cx); cx.notify(); }
    else exec("open", [path]);
  }

  currentFile() {
    const d = this.data;
    const x = this.tabList(d).find((x) => x.id === this.currentView(d));
    return x?.file ?? null;
  }

  content(t) {
    const d = this.data;
    if (d.kind === "file") {
      const f = d.file;
      const label = relToRepo(f.path);
      return looksLikeSpec(f.text) ? this.spec(t, f, label) : [this.md(t, `f:${f.path}`, label, f.text)];
    }
    const view = this.currentView(d);
    if (view === "specs") return this.specs(t, d);
    if (view === "tasks") return this.tasks(t, d);
    const f = this.currentFile();
    if (!f) return [div().text_color(t.dim).child("Nothing here yet.")];
    return [this.md(t, `f:${f.path}`, basename(f.path), f.text)];
  }

  // ---- specs --------------------------------------------------------------

  specs(t, d) {
    const out = [];
    if (d.specs.length > 1) {
      const chip = (id, label, on, cap) => div().id(id).px(10).py(3).rounded_full().cursor_pointer()
        .border_1().border_color(on ? t.accent : t.border).bg(on ? tint(t.accent, "22") : t.surface)
        .text_size(this.fs - 1.5).text_color(on ? t.foreground : t.muted)
        .on_click((_e, cx) => { this.capFilter = cap; cx.notify(); }).child(label);
      out.push(h_flex().gap(6).flex_wrap()
        .child(chip("osv-cap-all", "All capabilities", this.capFilter == null, null))
        .children(d.specs.map((s) => chip(`osv-cap-${s.cap}`, s.cap, this.capFilter === s.cap, s.cap))));
    }
    for (const s of d.specs) {
      if (this.capFilter && s.cap !== this.capFilter) continue;
      const doc = parseSpec(s.text);
      const counts = opCounts(doc);
      out.push(h_flex().items_center().gap(8).pt(6)
        .child(div().text_size(this.fs + 3).font_bold().child(s.cap))
        .children(Object.entries(counts).map(([op, n]) => this.pill(t, `${n} ${op}`, OPS[op].color(t)))));
      out.push(...this.spec(t, s, `specs/${s.cap}/spec.md`, doc));
    }
    return out;
  }

  spec(t, f, label, doc = parseSpec(f.text)) {
    const out = [];
    doc.sections.forEach((sec, si) => {
      const base = `s:${f.path}:${si}`;
      if (sec.heading && !sec.op) out.push(div().pt(4).text_size(this.fs + 1).font_semibold().text_color(t.muted).child(sec.heading));
      if (sec.op) {
        const c = OPS[sec.op].color(t);
        out.push(h_flex().items_center().gap(8).pt(8)
          .child(div().w(3).h(14).rounded_full().bg(c))
          .child(div().text_size(this.fs - 1).font_bold().text_color(c).child(sec.heading)));
      }
      if (sec.intro) out.push(this.md(t, `${base}:intro`, label, sec.intro));
      sec.requirements.forEach((r, ri) => out.push(this.requirement(t, sec.op, r, `${base}:${ri}`, label)));
    });
    return out;
  }

  requirement(t, op, r, key, label) {
    const c = op ? OPS[op].color(t) : t.border;
    const removed = op === "REMOVED";
    const allFolded = r.scenarios.length > 0 && r.scenarios.every((_, i) => this.folded.has(`${key}:${i}`));
    const card = v_flex().flex_1().min_w(0)
      .child(h_flex().items_center().gap(8).px(14).pt(11).pb(4)
        .when(Boolean(op), (el) => el.child(this.pill(t, OPS[op].label, c)))
        .child(div().flex_1().min_w(0).font_semibold().text_size(this.fs + 0.5)
          .when(removed, (el) => el.line_through().text_color(t.muted)).child(r.name))
        .when(r.scenarios.length > 0, (el) => el.child(
          div().id(`${key}-fold`).text_size(this.fs - 2).text_color(t.dim).cursor_pointer()
            .hover((s) => s.text_color(t.foreground))
            .on_click((_e, cx) => {
              r.scenarios.forEach((_, i) => (allFolded ? this.folded.delete(`${key}:${i}`) : this.folded.add(`${key}:${i}`)));
              cx.notify();
            })
            .child(`${r.scenarios.length} scenario${r.scenarios.length === 1 ? "" : "s"} ${allFolded ? "▸" : "▾"}`))))
      .when(Boolean(r.body), (el) => el.child(div().px(14).pb(8).child(this.md(t, `${key}:body`, `${label} › ${r.name}`, r.body))))
      .when(r.scenarios.length > 0, (el) => el.child(v_flex().px(10).pb(10).gap(6)
        .children(r.scenarios.map((s, i) => this.scenario(t, s, `${key}:${i}`, `${label} › ${r.name} › ${s.name}`)))));
    return h_flex().w_full().items_stretch().rounded(10).border_1().border_color(t.border).bg(t.background).overflow_hidden()
      .child(div().w(4).flex_shrink_0().bg(c))
      .child(card);
  }

  scenario(t, s, key, label) {
    const folded = this.folded.has(key);
    return v_flex().rounded(8).bg(t.raised).border_1().border_color(t.border)
      .child(h_flex().id(`${key}-h`).items_center().gap(6).px(10).py(6).cursor_pointer()
        .hover((st) => st.bg(t.hover))
        .on_click((_e, cx) => { folded ? this.folded.delete(key) : this.folded.add(key); cx.notify(); })
        .child(div().text_size(this.fs - 3).text_color(t.dim).child(folded ? "▸" : "▾"))
        .child(div().text_size(this.fs - 2).font_bold().text_color(t.muted).child("SCENARIO"))
        .child(div().flex_1().min_w(0).font_medium().text_size(this.fs - 0.5).child(s.name)))
      .when(!folded && Boolean(s.body), (el) => el.child(div().px(12).pb(8).child(this.md(t, `${key}:body`, label, s.body, { size: this.fs - 0.5 }))));
  }

  // ---- tasks --------------------------------------------------------------

  tasks(t, d) {
    const td = d.tasksDoc;
    const out = [];
    if (td.intro) out.push(this.md(t, `t:intro`, "tasks.md", td.intro));
    td.groups.forEach((g, gi) => {
      const done = g.items.filter((i) => i.done).length;
      const all = g.items.length;
      out.push(v_flex().w_full().rounded(10).border_1().border_color(t.border).bg(t.background).overflow_hidden()
        .child(h_flex().items_center().gap(10).px(14).py(9).border_b_1().border_color(t.border)
          .child(div().flex_1().min_w(0).font_semibold().child(g.title ?? "Tasks"))
          .when(all > 0, (el) => el
            .child(div().w(60).h(4).rounded_full().bg(t.raised).overflow_hidden()
              .child(div().h_full().w(`${Math.round((done / all) * 100)}%`).bg(done === all ? t.ansi2 : t.accent)))
            .child(div().text_size(this.fs - 2).text_color(done === all ? t.ansi2 : t.muted).child(`${done}/${all}`))))
        .child(v_flex().py(4).children(g.items.map((it) => this.taskRow(t, it))))
        .when(Boolean(g.notes), (el) => el.child(div().px(14).pb(10).child(this.md(t, `t:${gi}:notes`, `tasks.md › ${g.title}`, g.notes, { color: t.muted })))));
    });
    return out;
  }

  taskRow(t, it) {
    const box = div().id(`osv-task-${it.line}`).mt(2).w(16).h(16).rounded(4).flex_shrink_0().cursor_pointer()
      .border_1().border_color(it.done ? t.ansi2 : t.input).bg(it.done ? t.ansi2 : t.surface)
      .text_color(t.background).text_size(11).font_bold().flex().items_center().justify_center()
      .hover((s) => s.border_color(t.accent))
      .tooltip(it.done ? "Mark not done" : "Mark done")
      .on_click((_e, cx) => this.toggleTask(it, cx))
      .child(it.done ? "✓" : "");
    return h_flex().items_start().gap(10).pl(14 + it.indent * 20).pr(14).py(5)
      .child(box)
      .child(div().flex_1().min_w(0)
        .child(this.md(t, `t:line:${it.line}`, "tasks.md", it.text, { color: it.done ? t.muted : t.foreground })));
  }

  // ---- picker -------------------------------------------------------------

  picker(t) {
    const d = this.data;
    if (!d.root) return [div().text_color(t.muted).child("Open this beside a terminal in a repo that uses OpenSpec, or Cmd-click a change in an agent's output.")];
    const row = (dir) => h_flex().id(`osv-pick-${dir}`).items_center().gap(8).px(12).py(8).rounded(8).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.open({ path: dir, change: dir }, cx); cx.notify(); })
      .child(div().flex_1().min_w(0).truncate().font_medium().child(changeName(dir)))
      .child(div().text_size(this.fs - 2).text_color(t.dim).child(isArchived(dir) ? basename(dir).slice(0, 10) : ""));
    const out = [];
    out.push(div().text_size(this.fs - 1).font_bold().text_color(t.muted).child("ACTIVE CHANGES"));
    if (!d.active.length) out.push(div().px(12).text_color(t.dim).child("None in this repo."));
    out.push(v_flex().children(d.active.map(row)));
    if (d.archived.length) {
      out.push(div().pt(10).text_size(this.fs - 1).font_bold().text_color(t.muted).child("ARCHIVED"));
      out.push(v_flex().children(d.archived.map(row)));
    }
    return out;
  }

  // ---- review -------------------------------------------------------------

  composerBar(t) {
    const p = this.pending;
    const quote = p.quote.replace(/\s+/g, " ");
    return v_flex().px(14).py(10).gap(8).border_t_1().border_color(t.border).bg(t.chrome)
      .child(h_flex().items_center().gap(8)
        .child(div().w(3).h(16).rounded_full().bg(t.accent))
        .child(div().flex_1().min_w(0).truncate().italic().text_size(this.fs - 1).text_color(t.muted).child(`“${quote}”`))
        .child(div().text_size(this.fs - 2).text_color(t.dim).child(p.label)))
      .child(Textarea.new(this.composer).w_full().px(10).py(7).rounded(8).border_1().border_color(t.input)
        .bg(t.background).text_size(this.fs).text_color(t.foreground))
      .child(h_flex().gap(8).justify_end()
        .child(this.button(t, "osv-cancel", "Cancel", (_e, cx) => { this.pending = null; this.composer.set_value(""); this.composer.blur(); cx.notify(); }))
        .child(this.button(t, "osv-add", "Add comment", (_e, cx) => { this.addComment(); cx.notify(); }, { primary: true })));
  }

  drawer(t) {
    const list = this.comments();
    const term = this.agentTerminal();
    const agent = term ? agents().find((a) => a.address === term) : null;
    const who = agent ? `${agent.program?.name ?? "agent"} (${term})` : term;
    return v_flex().max_h(320).min_h(0).border_t_1().border_color(t.border).bg(t.chrome)
      .child(h_flex().items_center().gap(8).px(14).pt(10).pb(6)
        .child(div().flex_1().font_semibold().child(`Review comments · ${list.length}`))
        .child(this.button(t, "osv-clear", "Clear", (_e, cx) => { this.setComments([]); this.showComments = false; cx.notify(); }))
        .child(this.button(t, "osv-copy", "Copy", (_e, cx) => { cx.write_to_clipboard(reviewMessage(this.target, list)); notify({ title: "Review copied", level: "info" }); }))
        .child(this.button(t, "osv-send", term ? `Send to ${who}` : "No agent in this tab",
          (_e, cx) => { cx.spawn(async (cx) => this.sendComments(cx)); },
          { primary: true, disabled: !term, tooltip: "Pastes the comments into the agent's terminal and submits them" })))
      .child(v_flex().id("osv-comment-list").flex_1().min_h(0).overflow_y_scrollbar().px(14).pb(12).gap(6)
        .children(list.map((c) => v_flex().gap(3).px(10).py(7).rounded(8).bg(t.background).border_1().border_color(t.border)
          .child(h_flex().items_center().gap(6)
            .child(div().flex_1().min_w(0).truncate().text_size(this.fs - 2.5).text_color(t.dim).child(c.label))
            .child(div().id(`osv-del-${c.id}`).text_size(this.fs - 1).text_color(t.dim).cursor_pointer()
              .hover((s) => s.text_color(t.ansi1)).tooltip("Delete")
              .on_click((_e, cx) => { this.removeComment(c.id); cx.notify(); }).child("×")))
          .child(div().truncate().italic().text_size(this.fs - 1.5).text_color(t.muted).child(`“${c.quote.replace(/\s+/g, " ")}”`))
          .child(div().text_size(this.fs - 0.5).child(c.note)))));
  }
}
