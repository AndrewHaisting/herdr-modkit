// glance.js: compact sidebar widget (props: { role: "side" }) for Claude, Codex, and Antigravity.
// Renders one row per active agent (plus Antigravity 3P only when > 0% used), supports both
// expanded sidebar and collapsed rail mode, and opens the full dialog on click.

import { div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  exec, readTextFile, home, appHome, theme, settings, layout, run,
  checking, agents, shared, setShared, window as app,
} from "herdr";
import { buildSidebarRows, levelColor } from "./pace.js";
import { AGENT_META } from "./reduce.js";

const MOD = "agent-usage-gui";
export const SHARED_LIMITS_KEY = `${MOD}.limits`;
const COLLECT = () => `${appHome()}/mods/${MOD}/collect.mjs`;
const SNAPSHOT = () => `${home()}/.local/state/${MOD}/snapshot.json`;
const POLL_MS = 60_000;
const EXEC_TIMEOUT_MS = 20_000;

export function agentIcon(agent, size) {
  const path = AGENT_META[agent]?.icon ?? "icons/claude.svg";
  return image(path).w(size).h(size).flex_none();
}

export function publishLimits(limits, at) {
  if (!limits) return;
  const prev = shared(SHARED_LIMITS_KEY);
  if ((prev?.at ?? 0) >= at) return;
  setShared(SHARED_LIMITS_KEY, { at, limits });
}

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

const sidebarWidth = () => findNode(layout(), "sidebar")?.size?.px ?? 260;
const monoFont = () => settings()?.font_family ?? "JetBrains Mono";

export default class Glance {
  init(cx) {
    this.limits = null;
    this.limitsAt = 0;
    this.rows = [];
    this.hoverId = null;
    this.refreshing = false;
    this.error = null;

    if (checking()) return;

    cx.spawn(async (cx) => {
      await this.restoreFromSnapshot();
      cx.notify();
      await this.poll(cx, false);
    });
    cx.timer.every(POLL_MS, (cx) => {
      if (app()?.active === false || app()?.visible === false) return;
      cx.spawn(async (cx) => this.poll(cx, false));
    });
  }

  async restoreFromSnapshot() {
    const pub = shared(SHARED_LIMITS_KEY);
    if (pub?.limits) {
      this.limits = pub.limits;
      this.limitsAt = pub.at ?? 0;
      this.rows = buildSidebarRows(this.limits, Date.now());
      return;
    }
    try {
      const text = await readTextFile(SNAPSHOT());
      const doc = text ? JSON.parse(text) : null;
      if (doc?.limits) {
        this.limits = doc.limits;
        this.limitsAt = doc.at ?? 0;
        this.rows = buildSidebarRows(this.limits, Date.now());
      }
    } catch { /* no snapshot yet */ }
  }

  syncShared(now) {
    const pub = shared(SHARED_LIMITS_KEY);
    if (!pub?.limits || (pub.at ?? 0) <= this.limitsAt) return false;
    this.limits = pub.limits;
    this.limitsAt = pub.at;
    this.rows = buildSidebarRows(this.limits, now);
    return true;
  }

  async poll(cx, force = false) {
    if (this.refreshing) return;
    this.refreshing = true;
    this.error = null;
    if (force) cx.notify();
    try {
      const args = [COLLECT(), "--limits"];
      if (force) args.push("--force");
      const r = await exec("node", args, { timeout: EXEC_TIMEOUT_MS });
      if (r.code !== 0) {
        this.error = (r.stderr || `exit ${r.code}`).trim().split("\n")[0];
        return;
      }
      const doc = JSON.parse(r.stdout);
      if (doc?.limits) {
        this.limits = doc.limits;
        this.limitsAt = doc.at ?? Date.now();
        this.rows = buildSidebarRows(this.limits, Date.now());
        publishLimits(this.limits, this.limitsAt);
      }
    } catch (e) {
      this.error = String(e?.message ?? e).split("\n")[0];
    } finally {
      this.refreshing = false;
      cx.notify();
    }
  }

  openDialog() {
    run("mod.open", { name: MOD });
  }

  barTrack(t, row, h, tickH) {
    const fill = row.stale ? t.dim : levelColor(row.level, t);
    const pct = Math.max(0, Math.min(100, row.pct));
    return div()
      .relative()
      .w_full()
      .h(h)
      .flex_none()
      .rounded(h / 2)
      .bg(t.hover)
      .child(
        div()
          .absolute()
          .left(0)
          .top(0)
          .h_full()
          .w(`${pct}%`)
          .rounded(h / 2)
          .bg(fill),
      )
      .when(tickH > 0 && row.evenPct !== null, (d) =>
        d.child(
          div()
            .absolute()
            .left(`${Math.max(0, Math.min(100, row.evenPct))}%`)
            .top((h - tickH) / 2)
            .w(2)
            .h(tickH)
            .ml(-1)
            .bg(row.stale ? t.dim : t.foreground),
        ),
      );
  }

  refreshButton(t) {
    const btn = div()
      .id("aug-side-refresh")
      .size(18)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .rounded(4)
      .text_color(t.muted)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (!this.refreshing) cx.spawn(async (cx) => this.poll(cx, true));
      });
    if (this.refreshing) {
      return btn
        .tooltip("Refreshing usage…")
        .child(svg("mods/workspace-chrome/spinner.svg").size(12).spin(900));
    }
    return btn
      .cursor_pointer()
      .hover((st) => st.bg(t.hover).text_color(t.foreground))
      .tooltip("Refresh usage limits")
      .child(svg(`mods/${MOD}/refresh.svg`).size(12));
  }

  render() {
    this.syncShared(Date.now());
    const t = theme();
    const width = sidebarWidth();
    if (width < 160) return this.renderRail(t);
    return this.renderExpanded(t, width);
  }

  renderExpanded(t, width) {
    const rows = this.rows;
    const mono = monoFont();
    const wrap = v_flex()
      .id("aug-side")
      .size_full()
      .px(14)
      .py(6)
      .justify_center()
      .gap(4)
      .cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .on_click(() => this.openDialog());

    if (!rows.length) {
      return wrap.child(
        h_flex()
          .items_center()
          .gap(6)
          .child(
            div()
              .flex_1()
              .min_w(0)
              .truncate()
              .text_size(11.5)
              .text_color(t.dim)
              .child(this.error ? `Usage error: ${this.error}` : "Reading usage…"),
          )
          .child(this.refreshButton(t)),
      );
    }

    const labelW = width < 220 ? 64 : 76;
    for (const row of rows) {
      const pctText = `${Math.round(row.pct)}%`;
      wrap.child(
        h_flex()
          .id(`aug-side-row-${row.id}`)
          .h(14)
          .gap(width < 220 ? 5 : 8)
          .items_center()
          .tooltip(row.tooltip)
          .on_hover((over, cx) => {
            if (!over && this.hoverId !== row.id) return;
            this.hoverId = over ? row.id : null;
            cx.notify();
          })
          .child(
            h_flex()
              .w(labelW)
              .flex_none()
              .gap(4)
              .items_center()
              .child(agentIcon(row.agent, 12))
              .child(
                div()
                  .text_size(11.5)
                  .text_color(row.stale ? t.dim : t.muted)
                  .truncate()
                  .child(row.label),
              )
              .when(row.windowTag !== "7d", (d) =>
                d.child(div().text_size(9.5).text_color(t.dim).child(row.windowTag)),
              ),
          )
          .child(div().flex_1().min_w(0).child(this.barTrack(t, row, 4, 8)))
          .child(
            div()
              .w(32)
              .flex_none()
              .text_right()
              .font_family(mono)
              .text_size(11.5)
              .font_semibold()
              .text_color(row.stale ? t.dim : t.foreground)
              .child(pctText),
          ),
      );
    }

    // Footer: hovered row or most urgent row forecast + working agents count + refresh button
    const focus =
      rows.find((r) => r.id === this.hoverId) ??
      [...rows].sort((a, b) => b.danger - a.danger)[0];
    const focusColor = focus.stale ? t.dim : focus.level === "ok" ? t.muted : levelColor(focus.level, t);
    const working = agents().filter((a) => a.status === "working").length;

    const footer = h_flex()
      .id("aug-side-footer")
      .mt(1)
      .gap(6)
      .items_center()
      .text_size(11)
      .tooltip(rows.map((r) => r.tooltip).join("\n"))
      .child(agentIcon(focus.agent, 11))
      .child(
        div()
          .flex_1()
          .min_w(0)
          .truncate()
          .text_color(focusColor)
          .child(`${focus.windowTag === "5h" ? "5h · " : ""}${focus.words}`),
      );

    if (working > 0) {
      footer
        .child(
          div()
            .size(5)
            .rounded(2.5)
            .flex_none()
            .bg(t.working)
            .loop("opacity", { from: 0.25, to: 1, period: 1600 }),
        )
        .child(div().flex_none().text_color(t.muted).child(String(working)));
    }
    footer.child(this.refreshButton(t));
    return wrap.child(footer);
  }

  renderRail(t) {
    const rows = this.rows;
    const mono = monoFont();
    const col = v_flex()
      .id("aug-rail")
      .size_full()
      .items_center()
      .justify_center()
      .gap(3)
      .pb(2)
      .cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .on_click(() => this.openDialog());

    if (!rows.length) {
      return col
        .child(div().text_size(11).text_color(t.dim).child("—"))
        .child(this.refreshButton(t));
    }

    for (const row of rows.slice(0, 3)) {
      col.child(
        v_flex()
          .id(`aug-rail-${row.id}`)
          .items_center()
          .tooltip(row.tooltip)
          .child(
            h_flex()
              .gap(2)
              .items_center()
              .h(13)
              .child(agentIcon(row.agent, 10))
              .child(
                div()
                  .font_family(mono)
                  .text_size(10)
                  .font_semibold()
                  .text_color(row.stale ? t.dim : levelColor(row.level, t))
                  .child(`${Math.round(row.pct)}%`),
              ),
          )
          .child(div().w(28).child(this.barTrack(t, row, 2, 0))),
      );
    }
    return col.child(this.refreshButton(t));
  }
}
