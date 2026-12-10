// main.js: Agent Usage GUI for Herdr — Claude Code, Codex, and Antigravity (agy).
// Serves both the compact sidebar widget (props: { role: "side" }) and the full usage dialog.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import {
  exec, readTextFile, writeTextFile, home, appHome, checking,
  spaces, panes, agents, theme, settings, run, props, nextCommand,
  closeOverlay, window as app,
} from "herdr";
import {
  buildDialogRulers, levelColor, fmtAgo, fmtTokens, fmtMoney, fmtClock,
} from "./pace.js";
import {
  AGENTS, AGENT_META, RANGES, MONTHS,
  prepareDoc, buildRangeView, buildHeatmap,
} from "./reduce.js";
import Glance, { agentIcon, publishLimits } from "./glance.js";

const MOD = "agent-usage-gui";
const COLLECT = () => `${appHome()}/mods/${MOD}/collect.mjs`;
const SNAPSHOT = () => `${home()}/.local/state/${MOD}/snapshot.json`;
const SPINNER = "mods/workspace-chrome/spinner.svg";
const MONO = () => settings()?.font_family ?? "JetBrains Mono";
const COLLECT_TIMEOUT_MS = 60_000;
const REFRESH_EVERY_MS = 3 * 60_000;
const TICK_MS = 30_000;

function fade(hex, alpha) {
  if (typeof hex !== "string" || !hex.startsWith("#") || (hex.length !== 7 && hex.length !== 9)) return hex;
  const base = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;
  const v = Math.round(Math.max(0, Math.min(1, base * alpha)) * 255).toString(16);
  return hex.slice(0, 7) + (v.length < 2 ? "0" + v : v);
}

function fmtShortDate(ms) {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

function fmtPct(frac) {
  if (!Number.isFinite(frac) || frac <= 0) return "0%";
  if (frac < 0.01) return "<1%";
  return `${Math.round(frac * 100)}%`;
}

export default class AgentUsageGui extends View {
  init(_props, cx) {
    if (props()?.role === "side") {
      this.glance = new Glance();
      this.glance.init(cx);
      return;
    }

    this.overlay = props()?.overlay ?? null;
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();

    this.data = null;
    this.snapText = null;
    this.range = "week";
    this.agentFilter = null;
    this.projectFilter = null;
    this.hoverBar = null;
    this.hoverCell = null;
    this.busy = false;
    this.error = null;
    this.lastCollect = 0;

    // Cached derived views keyed by version + filters
    this.version = 0;
    this.viewCacheKey = null;
    this.rangeView = null;
    this.heatmap = null;
    this.rulers = [];

    if (checking()) return;

    cx.timer.after(200, () => this.handle.focus());
    cx.spawn(async (cx) => {
      await this.restore();
      cx.notify();
      await this.collect(cx, false);
    });
    cx.timer.every(TICK_MS, (cx) => {
      if (app()?.active === false || app()?.visible === false) return;
      if (!this.busy && Date.now() - this.lastCollect >= REFRESH_EVERY_MS) {
        cx.spawn(async (cx) => this.collect(cx, false));
        return;
      }
      cx.notify();
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "refresh") await this.collect(cx, true);
        else if (RANGES.some((r) => r.id === cmd)) {
          this.range = cmd;
          this.hoverBar = null;
        }
        cx.notify();
      }
    });
  }

  async restore() {
    try {
      const text = await readTextFile(SNAPSHOT());
      if (!text) return;
      this.snapText = text;
      const doc = JSON.parse(text);
      if (doc?.v === 1 && Array.isArray(doc.rows)) {
        this.applyDoc(doc);
      }
    } catch { /* no snapshot yet */ }
  }

  async saveSnapshot(doc) {
    const text = JSON.stringify(doc);
    try {
      await writeTextFile(SNAPSHOT(), text, this.snapText ?? null);
      this.snapText = text;
    } catch {
      try {
        const cur = await readTextFile(SNAPSHOT());
        await writeTextFile(SNAPSHOT(), text, cur ?? null);
        this.snapText = text;
      } catch { /* ignore snapshot write failure */ }
    }
  }

  applyDoc(doc) {
    this.data = prepareDoc(doc);
    this.version++;
    this.viewCacheKey = null;
    if (doc?.limits) publishLimits(doc.limits, doc.at ?? Date.now());
  }

  async collect(cx, force = false) {
    if (this.busy) return;
    this.busy = true;
    this.error = null;
    cx.notify();
    try {
      const args = [COLLECT()];
      if (force) args.push("--force");
      const r = await exec("node", args, { timeout: COLLECT_TIMEOUT_MS });
      if (r.code !== 0) {
        this.error = (r.stderr || `collector exited ${r.code}`).trim().split("\n")[0];
        return;
      }
      const doc = JSON.parse(r.stdout);
      this.applyDoc(doc);
      this.lastCollect = Date.now();
      await this.saveSnapshot(doc);
    } catch (e) {
      this.error = String(e?.message ?? e).split("\n")[0];
    } finally {
      this.busy = false;
      cx.notify();
    }
  }

  ensureViews() {
    if (!this.data) return;
    const key = `${this.version}|${this.range}|${this.agentFilter ?? ""}|${this.projectFilter ?? ""}`;
    if (this.viewCacheKey === key) return;
    this.viewCacheKey = key;
    this.rulers = buildDialogRulers(this.data.limits, this.data.now);
    this.rangeView = buildRangeView(this.data, this.range, {
      agent: this.agentFilter,
      project: this.projectFilter,
    });
    this.heatmap = buildHeatmap(this.data, {
      agent: this.agentFilter,
      project: this.projectFilter,
    });
  }

  openSpaceForProject(projectPath) {
    if (!projectPath) return null;
    const tabSpace = new Map();
    for (const s of spaces()) {
      for (const t of s.tabs ?? []) tabSpace.set(t.id, s.id);
    }
    for (const p of panes()) {
      if (!p.cwd) continue;
      if (p.cwd === projectPath || p.cwd.startsWith(projectPath + "/")) {
        const sid = tabSpace.get(p.tab);
        if (sid) return sid;
      }
    }
    return null;
  }

  onKey(e, cx) {
    if (e.key === "escape") {
      cx.stop_propagation();
      if (this.projectFilter) {
        this.projectFilter = null;
        this.hoverBar = null;
        cx.notify();
        return;
      }
      if (this.agentFilter) {
        this.agentFilter = null;
        this.hoverBar = null;
        cx.notify();
        return;
      }
      if (this.overlay) closeOverlay(this.overlay);
      return;
    }
    if (e.modifiers?.control || e.modifiers?.alt || e.modifiers?.platform || e.modifiers?.shift) return;
    const r = RANGES.find((x) => x.key === e.key);
    if (r) {
      this.range = r.id;
      this.hoverBar = null;
      cx.stop_propagation();
      cx.notify();
      return;
    }
    if (e.key === "r") {
      cx.stop_propagation();
      cx.spawn(async (cx) => this.collect(cx, true));
    }
  }

  render() {
    if (this.glance) return this.glance.render();

    this.ensureViews();
    const t = theme();

    return v_flex()
      .id("aug-root")
      .size_full()
      .bg(t.surface)
      .text_color(t.foreground)
      .track_focus(this.handle)
      .on_key_down((e, cx) => this.onKey(e, cx))
      .child(this.renderHeader(t))
      .child(
        v_flex()
          .id("aug-body")
          .flex_1()
          .min_h(0)
          .overflow_y_scroll()
          .track_scroll(this.scroll)
          .px(22)
          .py(16)
          .gap(18)
          .when(Boolean(this.error), (d) =>
            d.child(
              div()
                .px(12)
                .py(8)
                .rounded(6)
                .bg(fade(t.ansi1 ?? "#e05a5a", 0.14))
                .border_1()
                .border_color(fade(t.ansi1 ?? "#e05a5a", 0.35))
                .text_size(12.5)
                .text_color(t.ansi1 ?? "#e05a5a")
                .child(`Collection error: ${this.error}`),
            ),
          )
          .child(this.renderQuotas(t))
          .child(this.renderToolbar(t))
          .child(this.renderChart(t))
          .child(this.renderColumns(t))
          .child(this.renderHeatmap(t)),
      );
  }

  // ------------------------------------------------------------------ Header

  renderHeader(t) {
    const working = agents().filter((a) => a.status === "working").length;
    const updated = this.data ? `updated ${fmtAgo(this.data.now, Date.now())}` : this.busy ? "reading transcripts…" : "";

    return h_flex()
      .flex_none()
      .h(46)
      .px(22)
      .gap(12)
      .items_center()
      .border_b_1()
      .border_color(t.border)
      .child(div().text_size(15).font_semibold().child("Agent Usage"))
      .when(working > 0, (d) =>
        d.child(
          h_flex()
            .gap(6)
            .items_center()
            .px(8)
            .py(2)
            .rounded(10)
            .bg(fade(t.working, 0.14))
            .text_size(11.5)
            .text_color(t.muted)
            .child(
              div()
                .size(6)
                .rounded(3)
                .bg(t.working)
                .loop("opacity", { from: 0.3, to: 1, period: 1600 }),
            )
            .child(`${working} working`),
        ),
      )
      .child(div().flex_1())
      .child(div().text_size(11.5).text_color(t.muted).child(updated))
      .child(
        h_flex()
          .id("aug-refresh")
          .gap(5)
          .items_center()
          .px(8)
          .py(4)
          .rounded(5)
          .cursor_pointer()
          .text_color(t.muted)
          .hover((st) => st.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => cx.spawn(async (cx) => this.collect(cx, true)))
          .child(this.busy ? svg(SPINNER).size(13).spin(900) : svg(`mods/${MOD}/refresh.svg`).size(13))
          .child(div().text_size(11.5).text_color(t.dim).child("R")),
      )
      .when(Boolean(this.overlay), (d) =>
        d.child(
          div()
            .id("aug-close")
            .p(5)
            .rounded(5)
            .cursor_pointer()
            .text_color(t.muted)
            .hover((st) => st.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => {
              cx.stop_propagation();
              closeOverlay(this.overlay);
            })
            .child(svg("mods/pane/close.svg").size(14)),
        ),
      );
  }

  // ------------------------------------------------------------------ Quotas

  renderQuotas(t) {
    const rulers = this.rulers;
    const mono = MONO();
    const agyErr = this.data?.limits?.antigravity?.error ?? this.data?.limits?.antigravity?.staleError ?? null;

    const section = v_flex().gap(10);
    section.child(
      h_flex()
        .items_center()
        .gap(10)
        .child(div().text_size(12).font_semibold().text_color(t.muted).child("QUOTAS & LIMITS"))
        .when(Boolean(agyErr), (d) =>
          d.child(div().text_size(11).text_color(t.dim).child(`Antigravity note: ${agyErr}`)),
        ),
    );

    if (!rulers.length) {
      return section.child(
        div()
          .px(14)
          .py(12)
          .rounded(8)
          .bg(t.chrome)
          .border_1()
          .border_color(t.border)
          .text_size(12.5)
          .text_color(t.muted)
          .child(this.busy ? "Fetching quota readings…" : "No active quota readings found yet."),
      );
    }

    // Group rulers into rows of 2 cards
    const grid = v_flex().gap(10);
    for (let i = 0; i < rulers.length; i += 2) {
      const pair = rulers.slice(i, i + 2);
      const row = h_flex().gap(10);
      for (const r of pair) {
        const tone = r.subdued ? t.dim : levelColor(r.level, t);
        const pct = Math.max(0, Math.min(100, r.pct));
        const proj = r.projected !== null ? Math.max(pct, Math.min(100, r.projected)) : pct;

        row.child(
          v_flex()
            .id(`aug-ruler-${r.id}`)
            .flex_1()
            .min_w(0)
            .px(14)
            .py(11)
            .gap(7)
            .rounded(8)
            .bg(t.chrome)
            .border_1()
            .border_color(t.border)
            .child(
              h_flex()
                .items_center()
                .gap(7)
                .child(agentIcon(r.agent, 14))
                .child(div().text_size(13).font_semibold().text_color(r.subdued ? t.muted : t.foreground).child(r.title))
                .child(div().text_size(11.5).text_color(t.dim).child(r.sub))
                .child(div().flex_1())
                .child(
                  div()
                    .font_family(mono)
                    .text_size(14)
                    .font_semibold()
                    .text_color(r.subdued ? t.dim : t.foreground)
                    .child(`${Math.round(r.pct)}%`),
                ),
            )
            // Progress track with projected shadow + even-pace marker
            .child(
              div()
                .relative()
                .w_full()
                .h(8)
                .rounded(4)
                .bg(t.hover)
                .when(proj > pct + 1, (d) =>
                  d.child(
                    div()
                      .absolute()
                      .left(0)
                      .top(0)
                      .h_full()
                      .w(`${proj}%`)
                      .rounded(4)
                      .bg(fade(tone, 0.28)),
                  ),
                )
                .child(
                  div()
                    .absolute()
                    .left(0)
                    .top(0)
                    .h_full()
                    .w(`${pct}%`)
                    .rounded(4)
                    .bg(tone),
                )
                .when(r.evenPct !== null, (d) =>
                  d.child(
                    div()
                      .absolute()
                      .left(`${Math.max(0, Math.min(100, r.evenPct))}%`)
                      .top(-2)
                      .w(2)
                      .h(12)
                      .ml(-1)
                      .rounded(1)
                      .bg(t.foreground),
                  ),
                ),
            )
            .child(
              h_flex()
                .items_center()
                .gap(8)
                .text_size(11.5)
                .child(div().text_color(r.subdued ? t.dim : r.level === "ok" ? t.muted : tone).child(r.words))
                .child(div().flex_1())
                .when(r.evenPct !== null && !r.subdued, (d) =>
                  d.child(div().font_family(mono).text_size(11).text_color(t.dim).child(`even ${Math.round(r.evenPct)}%`)),
                ),
            ),
        );
      }
      if (pair.length === 1) row.child(div().flex_1());
      grid.child(row);
    }

    return section.child(grid);
  }

  // ------------------------------------------------------------------ Toolbar

  renderToolbar(t) {
    const rv = this.rangeView;
    const mono = MONO();

    const rangeTabs = h_flex().gap(4);
    for (const r of RANGES) {
      const active = this.range === r.id;
      rangeTabs.child(
        h_flex()
          .id(`aug-range-${r.id}`)
          .gap(4)
          .items_center()
          .px(10)
          .py(5)
          .rounded(6)
          .cursor_pointer()
          .text_size(12)
          .bg(active ? t.selected : t.chrome)
          .border_1()
          .border_color(active ? t.accent : t.border)
          .text_color(active ? t.foreground : t.muted)
          .hover((st) => st.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => {
            this.range = r.id;
            this.hoverBar = null;
            cx.notify();
          })
          .child(div().font_semibold().child(r.label))
          .child(div().text_size(10.5).text_color(t.dim).child(r.key)),
      );
    }

    const agentPills = h_flex().gap(5).items_center();
    const mkPill = (id, label, color, shareText, iconAgent) => {
      const active = this.agentFilter === id;
      return h_flex()
        .id(`aug-agent-${id ?? "all"}`)
        .gap(5)
        .items_center()
        .px(9)
        .py(5)
        .rounded(6)
        .cursor_pointer()
        .text_size(12)
        .bg(active ? t.selected : t.chrome)
        .border_1()
        .border_color(active ? (color ?? t.accent) : t.border)
        .text_color(active ? t.foreground : t.muted)
        .hover((st) => st.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => {
          this.agentFilter = active ? null : id;
          this.hoverBar = null;
          cx.notify();
        })
        .when(Boolean(iconAgent), (d) => d.child(agentIcon(iconAgent, 12)))
        .when(Boolean(color), (d) => d.child(div().size(6).rounded(3).bg(color)))
        .child(div().child(label))
        .when(Boolean(shareText), (d) => d.child(div().font_family(mono).text_size(11).text_color(t.dim).child(shareText)));
    };

    agentPills.child(mkPill(null, "All", null, null, null));
    for (const s of rv?.agentsSummary ?? []) {
      const meta = AGENT_META[s.agent];
      agentPills.child(mkPill(s.agent, meta.short, meta.color, s.T > 0 ? fmtPct(s.share) : "0%", s.agent));
    }

    const projMeta = this.projectFilter ? this.data?.projects?.[this.projectFilter] : null;

    const topRow = h_flex()
      .items_center()
      .gap(12)
      .child(rangeTabs)
      .child(agentPills)
      .when(Boolean(projMeta), (d) =>
        d.child(
          h_flex()
            .id("aug-clear-project")
            .gap(6)
            .items_center()
            .px(9)
            .py(4)
            .rounded(6)
            .cursor_pointer()
            .bg(fade(t.accent, 0.16))
            .border_1()
            .border_color(fade(t.accent, 0.45))
            .text_size(12)
            .text_color(t.foreground)
            .on_click((_e, cx) => {
              this.projectFilter = null;
              this.hoverBar = null;
              cx.notify();
            })
            .child(`Project: ${projMeta.name}`)
            .child(div().text_color(t.muted).child("×")),
        ),
      );

    // KPI summary strip
    const kpi = (label, value, sub = null) =>
      v_flex()
        .flex_1()
        .min_w(0)
        .px(13)
        .py(9)
        .gap(2)
        .rounded(8)
        .bg(t.chrome)
        .border_1()
        .border_color(t.border)
        .child(div().text_size(11).text_color(t.dim).child(label))
        .child(div().font_family(mono).text_size(17).font_semibold().text_color(t.foreground).child(value))
        .when(Boolean(sub), (d) => d.child(div().font_family(mono).text_size(10.5).text_color(t.muted).truncate().child(sub)));

    const tokSub = rv
      ? `in ${fmtTokens(rv.tok[0])} · out ${fmtTokens(rv.tok[1])} · cache ${fmtTokens(rv.tok[2] + rv.tok[3])}`
      : "";

    const statsRow = h_flex()
      .gap(10)
      .child(kpi("TOKENS", rv ? fmtTokens(rv.T) : "—", tokSub))
      .child(kpi("EST. VALUE", rv ? fmtMoney(rv.cost, rv.est) : "—", rv?.est ? "includes API estimates" : "direct cost"))
      .child(kpi("REPLIES", rv ? String(rv.n) : "—", rv && rv.subShare > 0.01 ? `${fmtPct(rv.subShare)} from subagents` : "turns in range"))
      .child(kpi("PROJECTS", rv ? String(rv.projects.length) : "—", rv ? `${rv.sessions.length} top sessions` : ""));

    return v_flex().gap(10).child(topRow).child(statsRow);
  }

  // ------------------------------------------------------------------ Stacked Bar Chart

  renderChart(t) {
    const rv = this.rangeView;
    const mono = MONO();
    const bars = rv?.bars ?? [];
    const maxBar = rv?.maxBar ?? 0;

    const hovered = this.hoverBar !== null && bars[this.hoverBar] ? bars[this.hoverBar] : null;
    let readout = "Hover a bar for details";
    if (hovered) {
      const when = rv.unit === "hour" ? `${fmtShortDate(hovered.at)} ${fmtClock(hovered.at)}` : fmtShortDate(hovered.at);
      const parts = AGENTS.map((a, i) => (hovered.byAgent[i] > 0 ? `${AGENT_META[a].short} ${fmtTokens(hovered.byAgent[i])}` : null)).filter(Boolean);
      readout = `${when} · ${fmtTokens(hovered.total)} tok · ${fmtMoney(hovered.cost, true)}${parts.length ? ` (${parts.join(" · ")})` : ""}`;
    }

    const header = h_flex()
      .items_center()
      .gap(10)
      .child(div().text_size(12).font_semibold().text_color(t.muted).child("USAGE OVER TIME"))
      .child(div().flex_1())
      .child(div().font_family(mono).text_size(11.5).text_color(hovered ? t.foreground : t.dim).child(readout));

    const CHART_H = 112;
    const barRow = h_flex().h(CHART_H).items_end().gap(bars.length > 35 ? 2 : 4);

    if (!bars.length || maxBar === 0) {
      barRow
        .justify_center()
        .items_center()
        .child(div().text_size(12.5).text_color(t.dim).child("No usage recorded in this range."));
    } else {
      bars.forEach((b, idx) => {
        const isHov = this.hoverBar === idx;
        const col = v_flex()
          .id(`aug-bar-${idx}`)
          .flex_1()
          .min_w(3)
          .h_full()
          .justify_end()
          .rounded(2)
          .when(isHov, (d) => d.bg(fade(t.hover, 0.8)))
          .on_hover((over, cx) => {
            if (!over && this.hoverBar !== idx) return;
            this.hoverBar = over ? idx : null;
            cx.notify();
          });

        if (b.total > 0) {
          const totalH = Math.max(3, Math.round((b.total / maxBar) * (CHART_H - 6)));
          const stack = v_flex().w_full().h(totalH).rounded_t(2).overflow_hidden();
          // Render top-to-bottom: antigravity, codex, claude
          for (let i = AGENTS.length - 1; i >= 0; i--) {
            const v = b.byAgent[i];
            if (v <= 0) continue;
            const segH = Math.max(2, Math.round((v / b.total) * totalH));
            const color = AGENT_META[AGENTS[i]].color;
            stack.child(div().w_full().h(segH).bg(isHov ? color : fade(color, 0.85)));
          }
          col.child(stack);
        } else {
          col.child(div().w_full().h(1).bg(t.border));
        }
        barRow.child(col);
      });
    }

    // X-axis first / middle / last tick labels
    const axis = h_flex().justify_between().text_size(10.5).font_family(mono).text_color(t.dim);
    if (bars.length > 0) {
      const fmtTick = (b) => (rv.unit === "hour" ? fmtClock(b.at) : fmtShortDate(b.at));
      axis
        .child(fmtTick(bars[0]))
        .child(fmtTick(bars[Math.floor(bars.length / 2)]))
        .child(fmtTick(bars[bars.length - 1]));
    }

    return v_flex()
      .p(14)
      .gap(8)
      .rounded(8)
      .bg(t.chrome)
      .border_1()
      .border_color(t.border)
      .child(header)
      .child(barRow)
      .child(axis);
  }

  // ------------------------------------------------------------------ 3 Columns: Projects, Models, Sessions

  renderColumns(t) {
    return h_flex()
      .gap(12)
      .items_start()
      .child(this.renderProjectsCol(t))
      .child(this.renderModelsCol(t))
      .child(this.renderSessionsCol(t));
  }

  card(t, title, countLabel, body) {
    return v_flex()
      .flex_1()
      .min_w(0)
      .p(13)
      .gap(8)
      .rounded(8)
      .bg(t.chrome)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .child(div().text_size(12).font_semibold().text_color(t.muted).child(title))
          .child(div().flex_1())
          .when(Boolean(countLabel), (d) => d.child(div().text_size(11).text_color(t.dim).child(countLabel))),
      )
      .child(body);
  }

  renderProjectsCol(t) {
    const rv = this.rangeView;
    const mono = MONO();
    const list = rv?.projects ?? [];
    const body = v_flex().gap(5);

    if (!list.length) {
      body.child(div().text_size(12).text_color(t.dim).child("No projects in range."));
      return this.card(t, "PROJECTS", null, body);
    }

    const maxT = list[0]?.T || 1;
    for (const p of list.slice(0, 10)) {
      const selected = this.projectFilter === p.key;
      const spaceId = this.openSpaceForProject(p.path);
      const pctW = Math.max(2, Math.round((p.T / maxT) * 100));

      // Stacked mini bar across agents for this project
      const miniBar = h_flex().w(`${pctW}%`).h(3).rounded(1.5).overflow_hidden();
      for (let i = 0; i < AGENTS.length; i++) {
        if (p.byAgent[i] <= 0) continue;
        const w = Math.max(4, Math.round((p.byAgent[i] / p.T) * 100));
        miniBar.child(div().h_full().w(`${w}%`).bg(AGENT_META[AGENTS[i]].color));
      }

      body.child(
        v_flex()
          .id(`aug-proj-${p.key}`)
          .px(7)
          .py(5)
          .gap(3)
          .rounded(5)
          .cursor_pointer()
          .when(selected, (d) => d.bg(t.selected))
          .hover((st) => st.bg(t.hover))
          .on_click((_e, cx) => {
            this.projectFilter = selected ? null : p.key;
            this.hoverBar = null;
            cx.notify();
          })
          .child(
            h_flex()
              .items_center()
              .gap(6)
              .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().text_color(t.foreground).child(p.name))
              .when(Boolean(p.sub), (d) => d.child(div().text_size(10.5).text_color(t.dim).child(p.sub)))
              .when(Boolean(spaceId), (d) =>
                d.child(
                  div()
                    .id(`aug-proj-go-${p.key}`)
                    .px(4)
                    .rounded(3)
                    .text_size(10.5)
                    .text_color(t.accent)
                    .tooltip("Jump to open space")
                    .hover((st) => st.bg(t.selected))
                    .on_click((_e, cx) => {
                      cx.stop_propagation();
                      run("space.select", { id: spaceId });
                      if (this.overlay) closeOverlay(this.overlay);
                    })
                    .child("↗"),
                ),
              )
              .child(div().font_family(mono).text_size(11.5).text_color(t.foreground).child(fmtTokens(p.T)))
              .child(div().w(48).text_right().font_family(mono).text_size(11).text_color(t.muted).child(fmtMoney(p.cost, p.est))),
          )
          .child(div().w_full().h(3).rounded(1.5).bg(t.hover).child(miniBar)),
      );
    }

    if (list.length > 10) {
      body.child(div().pt(2).text_size(11).text_color(t.dim).child(`+${list.length - 10} more projects`));
    }
    return this.card(t, "PROJECTS", `${list.length}`, body);
  }

  renderModelsCol(t) {
    const rv = this.rangeView;
    const mono = MONO();
    const groups = rv?.modelsByAgent ?? [];
    const body = v_flex().gap(10);

    if (!groups.length) {
      body.child(div().text_size(12).text_color(t.dim).child("No models in range."));
      return this.card(t, "MODELS", null, body);
    }

    for (const g of groups) {
      const meta = AGENT_META[g.agent];
      const block = v_flex().gap(4);
      block.child(
        h_flex()
          .items_center()
          .gap(6)
          .child(agentIcon(g.agent, 12))
          .child(div().text_size(11.5).font_semibold().text_color(t.muted).child(meta.label))
          .child(div().flex_1())
          .child(div().font_family(mono).text_size(11).text_color(t.dim).child(fmtTokens(g.T))),
      );

      for (const m of g.models.slice(0, 6)) {
        block.child(
          v_flex()
            .gap(2)
            .pl(18)
            .child(
              h_flex()
                .items_center()
                .gap(6)
                .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(m.name))
                .child(div().font_family(mono).text_size(11).text_color(t.muted).child(fmtTokens(m.T)))
                .child(div().w(44).text_right().font_family(mono).text_size(11).text_color(t.dim).child(fmtMoney(m.cost, m.est))),
            )
            .child(
              div()
                .w_full()
                .h(3)
                .rounded(1.5)
                .bg(t.hover)
                .child(div().h_full().w(`${Math.max(2, Math.round(m.share * 100))}%`).rounded(1.5).bg(fade(meta.color, 0.85))),
            ),
        );
      }
      body.child(block);
    }

    return this.card(t, "MODELS", null, body);
  }

  renderSessionsCol(t) {
    const rv = this.rangeView;
    const mono = MONO();
    const list = rv?.sessions ?? [];
    const body = v_flex().gap(7);

    if (!list.length) {
      body.child(div().text_size(12).text_color(t.dim).child("No sessions in range."));
      return this.card(t, "BIGGEST SESSIONS", null, body);
    }

    for (const s of list.slice(0, 7)) {
      body.child(
        v_flex()
          .px(7)
          .py(5)
          .gap(2)
          .rounded(5)
          .bg(fade(t.surface, 0.55))
          .child(
            h_flex()
              .items_center()
              .gap(6)
              .child(agentIcon(s.agent, 12))
              .child(
                div()
                  .flex_1()
                  .min_w(0)
                  .truncate()
                  .text_size(12)
                  .font_semibold()
                  .text_color(t.foreground)
                  .child(s.title || s.projectName),
              )
              .child(div().font_family(mono).text_size(11.5).text_color(t.foreground).child(fmtTokens(s.tok))),
          )
          .child(
            h_flex()
              .items_center()
              .gap(6)
              .pl(18)
              .text_size(11)
              .text_color(t.dim)
              .child(div().truncate().child(s.title ? `${s.projectName} · ${s.modelName}` : s.modelName))
              .child(div().flex_1())
              .when(s.cost !== null, (d) => d.child(div().font_family(mono).child(fmtMoney(s.cost, s.est))))
              .child(div().child(fmtAgo(s.last, Date.now()))),
          ),
      );
    }

    return this.card(t, "BIGGEST SESSIONS", null, body);
  }

  // ------------------------------------------------------------------ Heatmap

  renderHeatmap(t) {
    const hm = this.heatmap;
    const mono = MONO();
    if (!hm) return div();

    const baseColor = this.agentFilter ? AGENT_META[this.agentFilter].color : t.accent;
    const levels = [t.hover, fade(baseColor, 0.25), fade(baseColor, 0.48), fade(baseColor, 0.72), baseColor];

    const hov = this.hoverCell;
    const readout = hov
      ? `${fmtShortDate(hov.day)} · ${hov.T > 0 ? `${fmtTokens(hov.T)} tok · ${hov.n} replies` : "no activity"}`
      : `Last ${hm.weeks} weeks · ${hm.activeDays} active days · ${hm.streak}d best streak${hm.busiest ? ` · peak ${fmtTokens(hm.busiest.T)} (${fmtShortDate(hm.busiest.day)})` : ""}`;

    const grid = h_flex().gap(3);
    hm.columns.forEach((col, cIdx) => {
      const colEl = v_flex().gap(3);
      col.forEach((cell, rIdx) => {
        if (cell.future) {
          colEl.child(div().size(11));
          return;
        }
        colEl.child(
          div()
            .id(`aug-hm-${cIdx}-${rIdx}`)
            .size(11)
            .rounded(2)
            .bg(levels[cell.level] ?? t.hover)
            .on_hover((over, cx) => {
              if (!over && this.hoverCell?.day !== cell.day) return;
              this.hoverCell = over ? cell : null;
              cx.notify();
            }),
        );
      });
      grid.child(colEl);
    });

    return v_flex()
      .p(14)
      .gap(8)
      .rounded(8)
      .bg(t.chrome)
      .border_1()
      .border_color(t.border)
      .child(
        h_flex()
          .items_center()
          .gap(10)
          .child(div().text_size(12).font_semibold().text_color(t.muted).child("ACTIVITY"))
          .child(div().flex_1())
          .child(div().font_family(mono).text_size(11.5).text_color(hov ? t.foreground : t.dim).child(readout)),
      )
      .child(grid);
  }
}
