// glance.js: compact sidebar widget (props: { role: "side" }) for Claude, Codex, and Antigravity.
// Expanded mode shows each agent pool's 5h and 7d windows side by side (plus Antigravity 3P only
// when > 0% used); collapsed rail mode shows the more urgent window per agent. Click opens the dialog.

import { div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  exec, readTextFile, home, appHome, theme, settings, layout, run,
  checking, agents, shared, setShared, window as app,
} from "herdr";
import { buildSidebarRows, buildSidebarPools, fmtResetShort, levelColor, windowTooltip } from "./pace.js";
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
    this.pools = [];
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
      this.setLimitsView(Date.now());
      return;
    }
    try {
      const text = await readTextFile(SNAPSHOT());
      const doc = text ? JSON.parse(text) : null;
      if (doc?.limits) {
        this.limits = doc.limits;
        this.limitsAt = doc.at ?? 0;
        this.setLimitsView(Date.now());
      }
    } catch { /* no snapshot yet */ }
  }

  syncShared(now) {
    const pub = shared(SHARED_LIMITS_KEY);
    if (!pub?.limits || (pub.at ?? 0) <= this.limitsAt) return false;
    this.limits = pub.limits;
    this.limitsAt = pub.at;
    this.setLimitsView(now);
    return true;
  }

  // Rail rows (one urgent window per agent) and expanded pools (both windows).
  setLimitsView(now) {
    this.rows = buildSidebarRows(this.limits, now);
    this.pools = buildSidebarPools(this.limits, now);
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
        this.setLimitsView(Date.now());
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
    return this.renderExpanded(t);
  }

  renderExpanded(t) {
    const pools = this.pools;
    const wrap = v_flex()
      .id("aug-side")
      .size_full()
      .px(14)
      .py(6)
      .justify_center()
      .cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .on_click(() => this.openDialog());

    if (!pools.length) {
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

    const now = Date.now();
    const list = v_flex().gap(12).py(2);
    pools.forEach((pool, i) => {
      const name = h_flex()
        .h(18)
        .gap(6)
        .items_center()
        .child(agentIcon(pool.agent, 13))
        .child(
          div()
            .flex_1()
            .min_w(0)
            .truncate()
            .text_size(12)
            .text_color(pool.stale ? t.dim : t.muted)
            .child(pool.label),
        );
      if (i === 0) this.appendControls(t, name);
      list.child(
        v_flex()
          .gap(5)
          .child(name)
          .child(
            h_flex()
              .gap(22)
              .pl(19)
              .child(this.windowHalf(t, pool, "5h", pool.short, now))
              .child(this.windowHalf(t, pool, "7d", pool.week, now)),
          ),
      );
    });
    return wrap.child(list);
  }

  // Pulsing working-agent count (when > 0) and the refresh button, at the end of a name line.
  appendControls(t, line) {
    const working = agents().filter((a) => a.status === "working").length;
    if (working > 0) {
      line
        .child(
          div()
            .size(5)
            .rounded(2.5)
            .flex_none()
            .bg(t.working)
            .loop("opacity", { from: 0.25, to: 1, period: 1600 }),
        )
        .child(div().flex_none().text_size(11).text_color(t.muted).child(String(working)));
    }
    line.child(this.refreshButton(t));
  }

  // One window of a pool: "5h  25%      2h 27m" header over a bar with an even-pace tick.
  windowHalf(t, pool, tag, ev, now) {
    const mono = monoFont();
    const color = !ev ? t.dim : pool.stale ? t.dim : levelColor(ev.level, t);
    const bar = ev
      ? this.barTrack(t, { ...ev, stale: pool.stale }, 5, 9)
      : div().w_full().h(5).flex_none().rounded(2.5).bg(t.hover);
    return v_flex()
      .id(`aug-side-${pool.id}-${tag}`)
      .flex_1()
      .min_w(0)
      .gap(5)
      .tooltip(windowTooltip(pool.label, tag, ev, now))
      .child(
        h_flex()
          .h(15)
          .gap(6)
          .items_center()
          .child(div().flex_none().text_size(10.5).text_color(t.dim).child(tag))
          .child(
            div()
              .flex_none()
              .font_family(mono)
              .text_size(12)
              .font_semibold()
              .text_color(color)
              .child(ev ? `${Math.round(ev.pct)}%` : "—"),
          )
          .child(div().flex_1())
          .child(
            div()
              .min_w(0)
              .truncate()
              .font_family(mono)
              .text_size(10.5)
              .text_color(t.dim)
              .child(fmtResetShort(ev?.resets, now)),
          ),
      )
      .child(bar);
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
