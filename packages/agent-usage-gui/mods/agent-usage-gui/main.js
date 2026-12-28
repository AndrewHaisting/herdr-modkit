// main.js: Agent Usage GUI for Herdr — Claude Code, Codex, Antigravity, and OpenCode.
// Serves both the compact sidebar widget (props: { role: "side" }) and the full usage dialog.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, HoverCard, ScrollHandle } from "gpui-base";
import {
  readTextFile, home, appHome, checking,
  agents, terminals, theme, settings, props, nextCommand,
  closeOverlay, window as app,
} from "herdr";
import {
  fmtAgo, fmtTokens,
} from "./pace.js";
import {
  RANGES, MONTHS,
  prepareDoc, buildHeatmap,
} from "./reduce.js";
import WorkingRows from "./working-rows.js";
import { workingRoster } from "./working.js";
import Glance, { publishLimits, runNode } from "./glance.js";

import { quotaCards } from "./quota-cards.js";
import { buildQuotaWindows } from "./quota-windows.js";
import UsageSection from "./usage-section.js";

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

export default class AgentUsageGui extends View {
  init(_props, cx) {
    if (props()?.role === "side") {
      this.glance = new Glance();
      this.glance.init(cx);
      return;
    }

    this.overlay = props()?.overlay ?? null;
    this.workingRows = new WorkingRows(this.overlay, cx);
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();

    this.data = null;
    this.usage = new UsageSection();
    this.hoverCell = null;
    this.busy = false;
    this.error = null;
    this.lastCollect = 0;

    this.version = 0; // bumped per document, so derived views know when to rebuild
    this.heatmap = null;
    this.quotaPools = [];
    this.quotaMinute = null;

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
          this.usage.setRange(cmd);
        }
        cx.notify();
      }
    });
  }

  async restore() {
    try {
      const text = await readTextFile(SNAPSHOT());
      if (!text) return;
      const doc = JSON.parse(text);
      if (doc?.v === 1 && Array.isArray(doc.rows)) {
        this.applyDoc(doc);
      }
    } catch { /* no snapshot yet */ }
  }

  applyDoc(doc) {
    this.data = prepareDoc(doc);
    this.version++;
    this.heatmap = buildHeatmap(this.data);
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
      const r = await runNode(args, { timeout: COLLECT_TIMEOUT_MS });
      if (r.code !== 0) {
        this.error = (r.stderr || `collector exited ${r.code}`).trim().split("\n")[0];
        return;
      }
      const doc = JSON.parse(r.stdout);
      this.applyDoc(doc);
      this.lastCollect = Date.now(); // collect.mjs persists snapshot.json itself
    } catch (e) {
      this.error = String(e?.message ?? e).split("\n")[0];
    } finally {
      this.busy = false;
      cx.notify();
    }
  }

  onKey(e, cx) {
    if (e.key === "escape") {
      cx.stop_propagation();
      if (this.usage.closeMenu()) cx.notify();
      else if (this.overlay) closeOverlay(this.overlay);
      return;
    }
    if (e.modifiers?.control || e.modifiers?.alt || e.modifiers?.platform || e.modifiers?.shift) return;
    const r = RANGES.find((x) => x.key === e.key);
    if (r) {
      this.usage.setRange(r.id);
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
          .child(this.usage.render(t, this.data, this.version))
          .child(this.renderHeatmap(t)),
      );
  }

  // ------------------------------------------------------------------ Header

  workingCard(t, { rows, helpers, total }) {
    const card = v_flex().id("working-list")
      .on_hover((over, cx) => this.workingRows.hover("list", over, cx)).w(400).max_h(450).overflow_y_scroll()
      .bg(t.chrome ?? t.popover).text_color(t.foreground).border_1().border_color(t.border)
      .rounded(10).shadow_lg().px(5).py(8)
      .child(div().px(8).py(5).flex_none().text_size(11.5).font_semibold().text_color(t.muted)
        .child(`${total - helpers} agent${total - helpers === 1 ? "" : "s"}  ·  ${helpers} subagent${helpers === 1 ? "" : "s"}`))
      .children(this.workingRows.render(rows, t));
    const badge = h_flex().id("working-badge")
      .on_hover((over, cx) => this.workingRows.hover("badge", over, cx)).gap(6).items_center().px(8).py(2).rounded(10)
      .bg(fade(t.working, 0.14)).hover(d => d.bg(fade(t.working, 0.24)))
      .text_size(11.5).text_color(t.muted)
      .child(div().size(6).rounded(3).bg(t.working).loop("opacity", { from: 0.3, to: 1, period: 1600 }))
      .child(`${total} working`);
    return HoverCard.new("working").anchor("top_left").open_delay(180).close_delay(250)
      .trigger(badge).content(card);
  }

  renderHeader(t) {
    const roster = workingRoster(agents(), terminals());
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
      .when(roster.total > 0, d => d.child(this.workingCard(t, roster)))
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
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    if (this.data && (this.quotaVersion !== this.version || this.quotaMinute !== minute)) {
      this.quotaPools = buildQuotaWindows(this.data, now);
      this.quotaVersion = this.version;
      this.quotaMinute = minute;
    }
    const agyErr = this.data?.limits?.antigravity?.error ?? this.data?.limits?.antigravity?.staleError ?? null;

    const section = v_flex().gap(10);
    section.child(
      h_flex()
        .items_center()
        .gap(10)
        .child(div().text_size(12).font_semibold().text_color(t.muted).child("LIMITS"))
        .when(Boolean(agyErr), (d) =>
          d.child(div().text_size(11).text_color(t.dim).child(`Antigravity note: ${agyErr}`)),
        ),
    );

    if (!this.quotaPools.length) {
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

    return section.child(quotaCards(this.quotaPools, t, now));
  }

  // ------------------------------------------------------------------ Heatmap

  renderHeatmap(t) {
    const hm = this.heatmap;
    const mono = MONO();
    if (!hm) return div();

    const baseColor = t.accent;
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
      .rounded(10)
      .bg(fade(t.foreground, 0.025))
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
