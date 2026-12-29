// usage-section.js: the dashboard's Usage section. A breakdown on the left doubles as the legend
// for the stacked bars on the right.

import { div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex, Popover } from "gpui-base";
import { settings } from "herdr";
import { fmtClock, fmtMoney, fmtTokens } from "./pace.js";
import { MONTHS, projectOptions, RANGES } from "./reduce.js";
import { fade, layer, P } from "./quota-chart.js";
import { BREAKDOWNS, buildUsage, niceMax, segmentsOf } from "./usage-breakdown.js";

const MONO = () => settings()?.font_family ?? "JetBrains Mono";
const CARD_H = 292;
const PLOT_H = 196;
const GUTTER = 40;

const money = (cost, est) => (cost === null ? "—" : fmtMoney(cost, est));
const shortDate = (ms) => `${new Date(ms).getDate()} ${MONTHS[new Date(ms).getMonth()]}`;

export default class UsageSection {
  constructor() {
    this.range = "month";
    this.breakdown = "model";
    this.project = null;
    this.expanded = new Set();
    this.menu = null;
    this.hoverSlot = null;
    this.hoverRow = null;
    this.cache = { key: null, view: null };
  }

  setRange(id) {
    this.range = id;
    this.resetHover();
  }

  resetHover() {
    this.hoverSlot = null;
    this.hoverRow = null;
  }

  /** Closes an open menu. Returns whether there was one, so Escape can fall through. */
  closeMenu() {
    const open = this.menu !== null;
    this.menu = null;
    return open;
  }

  view(data, version) {
    const key = `${version}|${this.range}|${this.breakdown}|${this.project}`;
    if (this.cache.key !== key) this.cache = { key, view: buildUsage(data, this.range, this.breakdown, this.project) };
    return this.cache.view;
  }

  render(t, data, version) {
    const controls = h_flex().gap(8).child(this.dropdown(t, "range",
      RANGES.map((r) => ({ id: r.id, label: r.title, short: r.label, hint: r.key })),
      this.range, (id) => this.setRange(id)));
    if (data) {
      const projects = projectOptions(data.projects);
      if (this.project !== null && !data.projects[this.project]) this.project = null;
      controls.child(this.dropdown(t, "project", projects, this.project, (id) => {
        this.project = id;
        this.resetHover();
      }));
    }
    const section = v_flex().gap(10)
      .child(div().text_size(12).font_semibold().text_color(t.muted).child("USAGE"))
      .child(controls);
    if (!data) return section.child(this.card(t).child(this.note(t, "Reading usage…")));
    const view = this.view(data, version);
    return section.child(h_flex().w_full().gap(12)
      .child(this.renderBreakdown(t, view))
      .child(this.renderChart(t, view)));
  }

  card(t) {
    return v_flex().h(CARD_H).p(14).gap(10).rounded(10).border_1().border_color(t.border).bg(fade(t.foreground, 0.025));
  }

  note(t, text) {
    return v_flex().flex_1().items_center().justify_center().text_size(12.5).text_color(t.dim).child(text);
  }

  dropdown(t, id, options, current, pick) {
    const selected = options.find((o) => o.id === current);
    const trigger = h_flex().id(`usage-${id}`).gap(6).items_center().px(9).py(4).rounded(6).cursor_pointer()
      .border_1().border_color(t.border).bg(fade(t.foreground, 0.025)).hover((s) => s.bg(t.hover))
      .text_size(12).text_color(t.foreground)
      .child(div().max_w(240).truncate().child(selected.short ?? selected.label))
      .child(div().text_size(9).text_color(t.muted).child("▼"));
    const list = v_flex().min_w(150).p(4).rounded(8).border_1().border_color(t.border)
      .bg(t.popover ?? t.chrome).text_color(t.foreground).shadow_lg();
    if (id === "project") list.id("usage-projects").w(260).max_h(280).overflow_y_scroll();
    for (const o of options) {
      list.child(h_flex().id(`usage-${id}-${o.id}`).flex_none().gap(12).items_center().px(8).py(5).rounded(5).cursor_pointer()
        .text_size(12).bg(o.id === current ? t.selected : fade(t.foreground, 0)).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          this.menu = null;
          pick(o.id);
          cx.notify();
        })
        .child(div().flex_1().min_w(0).truncate().child(o.label))
        .when(Boolean(o.hint), (d) => d.child(div().text_size(10.5).text_color(t.dim).child(o.hint))));
    }
    return Popover.new(`usage-${id}-menu`).anchor("top_left")
      .open(this.menu === id)
      .on_open_change((open, cx) => {
        this.menu = open ? id : this.menu === id ? null : this.menu;
        cx.notify();
      })
      .trigger(trigger).content(list);
  }

  // ------------------------------------------------------------------ Breakdown (the legend)

  renderBreakdown(t, view) {
    const list = v_flex().id("usage-rows").flex_1().min_h(0).overflow_y_scroll().gap(2);
    for (const g of view.groups) {
      const open = Boolean(g.children) && this.expanded.has(g.key);
      list.child(this.row(t, g, { open }));
      if (open) for (const m of g.children) list.child(this.row(t, m, { child: true }));
    }
    return this.card(t).w(320).flex_none()
      .child(h_flex().items_center()
        .child(this.dropdown(t, "breakdown", BREAKDOWNS, this.breakdown, (id) => {
          this.breakdown = id;
          this.resetHover();
        }))
        .child(div().flex_1())
        .child(div().text_size(11.5).text_color(t.dim).child(RANGES.find((r) => r.id === this.range).title)))
      .child(view.groups.length ? list : this.note(t, "Nothing to break down."));
  }

  row(t, item, { open = false, child = false }) {
    const expandable = Boolean(item.children);
    const mono = MONO();
    const el = h_flex().id(`usage-row-${item.key}`).flex_none().gap(8).items_center().px(6).py(5).rounded(5)
      .hover((s) => s.bg(t.hover))
      .on_hover((over, cx) => {
        if (!over && this.hoverRow !== item.key) return;
        this.hoverRow = over ? item.key : null;
        cx.notify();
      });
    if (child) el.pl(24);
    if (expandable) {
      el.cursor_pointer().on_click((_e, cx) => {
        if (!this.expanded.delete(item.key)) this.expanded.add(item.key);
        cx.notify();
      });
    }
    // An expanded company has no color of its own in the bars, so its swatch is an outline.
    const swatch = div().size(9).flex_none().rounded(2);
    if (open) swatch.border_1().border_color(item.color);
    else swatch.bg(fade(item.color, item.shade ?? 1));
    return el
      .child(swatch)
      .child(h_flex().flex_1().min_w(0).gap(6).items_center()
        .child(div().min_w(0).truncate().text_size(12.5).text_color(child ? t.muted : t.foreground).child(item.label))
        .when(Boolean(item.sub), (d) => d.child(div().flex_none().text_size(10.5).text_color(t.dim).child(item.sub)))
        .when(expandable, (d) => d.child(div().flex_none().text_size(9).text_color(t.dim).child(open ? "▼" : "▶"))))
      .child(div().flex_none().font_family(mono).text_size(11.5).text_color(t.foreground)
        .child(fmtTokens(item.T)))
      .child(div().flex_none().w(52).text_right().font_family(mono).text_size(11).text_color(t.muted)
        .child(money(item.cost, item.est)));
  }

  // ------------------------------------------------------------------ Chart

  slotLabel(view, i) {
    const at = view.starts[i];
    if (view.unit === "hour") {
      const clock = fmtClock(at);
      // A clock change can repeat an hour, so tell the two apart.
      const repeated = [i - 1, i + 1].some((j) => j in view.starts && fmtClock(view.starts[j]) === clock);
      const offset = -new Date(at).getTimezoneOffset() / 60;
      return `${shortDate(at)} ${clock}${repeated ? ` (UTC${offset < 0 ? "" : "+"}${offset})` : ""}`;
    }
    return view.unit === "week" ? `Week of ${shortDate(at)}` : shortDate(at);
  }

  /** Details for one bar, on whichever side of it has more room. */
  tooltip(t, view, segments, i) {
    const mono = MONO();
    const line = (mark, label, tokens, cost) => h_flex().w_full().gap(8).items_center()
      .child(h_flex().w(10).flex_none().justify_center().child(mark))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(label))
      .child(div().flex_none().font_family(mono).text_size(11.5).text_color(t.foreground).child(tokens))
      .child(div().flex_none().w(50).text_right().font_family(mono).text_size(11).text_color(t.muted).child(cost));
    const tip = v_flex().absolute().top(6).w(250).gap(5).px(11).py(9).rounded(7)
      .border_1().border_color(t.border).bg(t.popover ?? t.chrome).shadow_lg()
      .child(div().text_size(12).font_semibold().text_color(t.foreground).child(this.slotLabel(view, i)));
    const used = segments.filter((s) => s.values[i] > 0);
    for (const s of used) {
      tip.child(line(div().size(8).rounded(2).bg(fade(s.color, s.shade ?? 1)), s.label, fmtTokens(s.values[i]), money(s.costs[i], s.ests[i])));
    }
    if (!used.length) tip.child(div().text_size(12).text_color(t.muted).child("No usage"));
    if (used.length > 1) {
      tip.child(div().w_full().h(1).bg(t.border))
        .child(line(div(), "Total", fmtTokens(view.values[i]), money(view.costs[i], view.ests[i])));
    }
    if (view.average[i] !== null) {
      tip.child(line(div().w(10).h(2).rounded(1).bg(t.foreground), view.averageLabel, fmtTokens(view.average[i]), ""));
    }
    const n = view.starts.length;
    return i < n / 2 ? tip.left(P(((i + 1) / n) * 100)).ml(6) : tip.right(P((1 - i / n) * 100)).mr(6);
  }

  renderChart(t, view) {
    const mono = MONO();
    const slot = this.hoverSlot;
    const card = this.card(t).flex_1().min_w(0)
      .child(h_flex().h(25).items_center().gap(8)
        .child(div().font_family(mono).text_size(13).text_color(t.foreground).child(`${fmtTokens(view.T)} tokens`))
        .child(div().font_family(mono).text_size(13).text_color(t.muted).child(`· ${money(view.cost, view.est)}`))
        .child(div().flex_1())
        .child(div().w(14).h(2).rounded(1).bg(t.foreground))
        .child(div().text_size(11.5).text_color(t.muted).child(view.averageLabel)));
    if (!(view.T > 0)) return card.child(this.note(t, "No usage recorded in this range."));

    const n = view.starts.length;
    const top = niceMax(Math.max(...view.values, ...view.average));
    const segments = segmentsOf(view.groups, this.expanded);
    const lit = (s) => this.hoverRow === null || s.key === this.hoverRow || s.parent === this.hoverRow;

    const plot = div().relative().flex_1().min_w(0).h(PLOT_H);
    const scale = div().relative().w(GUTTER).flex_none().h(PLOT_H);
    for (const share of [1, 0.5, 0]) {
      const y = Math.round((1 - share) * (PLOT_H - 1));
      plot.child(div().absolute().left(0).top(y).w_full().h(1).bg(fade(t.foreground, share ? 0.06 : 0.14)));
      scale.child(div().absolute().left(0).top(Math.min(PLOT_H - 14, Math.max(0, y - 7)))
        .font_family(mono).text_size(10.5).text_color(t.dim).child(share ? fmtTokens(top * share) : "0"));
    }

    const bars = h_flex().absolute().top(0).left(0).size_full();
    for (let i = 0; i < n; i++) {
      const total = view.values[i];
      const height = total > 0 ? Math.max(1, (total / top) * PLOT_H) : 0;
      const stack = v_flex().w("70%").max_w(30).h(height).flex_none().rounded_t(3).overflow_hidden();
      const used = segments.filter((s) => s.values[i] > 0).reverse();
      used.forEach((s, k) => {
        const h = (s.values[i] / total) * height;
        // The separator comes out of the segment, so splitting a bar never makes it taller.
        stack.child(v_flex().w_full().h(h).flex_none().when(k > 0 && h > 2, (d) => d.pt(1))
          .child(div().w_full().flex_1().bg(fade(s.color, (s.shade ?? 1) * (lit(s) ? 1 : 0.18)))));
      });
      bars.child(v_flex().id(`usage-slot-${i}`).flex_1().min_w(0).h_full().justify_end().items_center()
        .when(slot === i, (d) => d.bg(fade(t.foreground, 0.06)))
        .on_hover((over, cx) => {
          if (!over && this.hoverSlot !== i) return;
          this.hoverSlot = over ? i : null;
          cx.notify();
        })
        .child(stack));
    }
    plot.child(bars);
    const points = view.average.flatMap((v, i) => (v === null ? [] : [[P(((i + 0.5) / n) * 100), P(100 - (v / top) * 100)]]));
    if (points.length > 1) {
      plot.child(layer(PathBuilder.stroke(1.75).add_polygon(points, false).build(), fade(t.foreground, 0.8)));
    }
    if (slot !== null && slot < n) plot.child(this.tooltip(t, view, segments, slot));

    const axis = div().relative().h(14).ml(GUTTER);
    const ticks = n <= 8 ? [...Array(n).keys()] : [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (n - 1)));
    for (const i of ticks) {
      axis.child(div().absolute().top(0).left(P(((i + 0.5) / n) * 100)).w(60).ml(-30).text_center()
        .font_family(mono).text_size(10.5).text_color(t.dim)
        .child(view.unit === "hour" ? fmtClock(view.starts[i]) : shortDate(view.starts[i])));
    }
    return card.child(h_flex().w_full().child(scale).child(plot)).child(axis);
  }
}
