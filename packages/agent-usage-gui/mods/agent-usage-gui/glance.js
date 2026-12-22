// glance.js: compact sidebar widget (props: { role: "side" }) for Claude, Codex, and Antigravity.
// Expanded mode shows each agent pool's 5h and 7d windows side by side (plus Antigravity 3P only
// when > 0% used); collapsed rail mode shows the more urgent window per agent. Click opens the dialog.

import { div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import {
  exec, readTextFile, home, appHome, theme, settings, layout, props, run,
  checking, shared, setShared, window as app,
} from "herdr";
import {
  buildSidebarRows, buildSidebarPools, fmtResetShort, sidebarStatus,
  levelColor, windowTooltip, refreshTooltip, orderGlancePools, orderGlanceRows, glanceCanonIndex,
} from "./pace.js";
import { AGENT_META } from "./reduce.js";
import { nodeRunner } from "./node.js";

const MOD = "agent-usage-gui";
export const runNode = nodeRunner(exec);
export const SHARED_LIMITS_KEY = `${MOD}.limits`;
const COLLECT = () => `${appHome()}/mods/${MOD}/collect.mjs`;
const SNAPSHOT = () => `${home()}/.local/state/${MOD}/snapshot.json`;
const POLL_MS = 60_000;
const EXEC_TIMEOUT_MS = 20_000;
// A poll still "in flight" after this long is treated as lost (its task was dropped, e.g. across a
// script reload, so its finally never ran) and no longer blocks new polls or pins the spinner.
const POLL_STUCK_MS = EXEC_TIMEOUT_MS + 10_000;

// Reorders slide each slot to its new `top` natively. Pitches must match the fixed row metrics:
// expanded = name line 18 + gap 5 + window (15 + 5 + 5) + list gap 12; rail = row (13 + 2) + gap 3.
const REORDER_MOTION = { duration: 350, easing: "ease-in-out" };
const POOL_H = 48;
const POOL_GAP = 12;
const RAIL_ROW_H = 15;
const RAIL_GAP = 3;
const RAIL_MAX = 3;
const CONTROLS_W = 96; // room kept on the top name line for the pinned status + refresh controls
const slotsHeight = (n, h, gap) => (n > 0 ? n * h + (n - 1) * gap : 0);
// Children are emitted in a fixed (canonical) order and only their `top` changes on a reorder, so
// each element keeps its identity and the native transition slides it, however children are keyed.
const bySlotStable = (list) =>
  list.map((item, slot) => ({ item, slot }))
    .sort((a, b) => glanceCanonIndex(a.item.id) - glanceCanonIndex(b.item.id) || a.slot - b.slot);

export function agentIcon(agent, size) {
  const path = AGENT_META[agent]?.icon ?? "mods/agent-usage-gui/claude.svg";
  if (agent === "codex") return svg(path).size(size).flex_none().text_color("#ffffff").opacity(0.8);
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
    this.order = null; // pool ids in last displayed order; keeps near-ties from flapping
    this.refreshing = false;
    this.manualRefreshing = false;
    this.pendingForce = false;
    this.pollSeq = 0;
    this.pollStartedAt = 0;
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

  // Rail rows (one urgent window per agent) and expanded pools (both windows), ordered by pace
  // headroom: the pool furthest under its even pace first.
  setLimitsView(now) {
    this.pools = orderGlancePools(buildSidebarPools(this.limits, now), this.order);
    this.order = this.pools.map((p) => p.id);
    this.rows = orderGlanceRows(buildSidebarRows(this.limits, now), this.order);
  }

  // True while a poll is genuinely in flight; a poll older than POLL_STUCK_MS is abandoned.
  pollInFlight(now) {
    if (!this.refreshing) return false;
    if (now - this.pollStartedAt < POLL_STUCK_MS) return true;
    this.refreshing = false;
    this.pendingForce = false;
    this.manualRefreshing = false;
    return false;
  }

  async poll(cx, force = false) {
    if (this.pollInFlight(Date.now())) {
      if (force && !this.manualRefreshing) {
        this.pendingForce = true;
        this.manualRefreshing = true;
        cx.notify();
      }
      return;
    }
    const seq = ++this.pollSeq;
    this.refreshing = true;
    this.pollStartedAt = Date.now();
    this.manualRefreshing = force;
    this.error = null;
    cx.notify();
    try {
      const args = [COLLECT(), "--limits"];
      if (force) args.push("--force");
      const r = await runNode(args, { timeout: EXEC_TIMEOUT_MS });
      if (seq !== this.pollSeq) return;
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
      if (seq === this.pollSeq) this.error = String(e?.message ?? e).split("\n")[0];
    } finally {
      // A newer poll superseded this one after it was abandoned: leave the state to that poll.
      if (seq !== this.pollSeq) return;
      const runPending = this.pendingForce;
      this.pendingForce = false;
      this.refreshing = false;
      if (runPending) {
        cx.spawn(async (cx) => this.poll(cx, true));
      } else {
        this.manualRefreshing = false;
        cx.notify();
      }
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

  refreshButton(t, now, { rail = false } = {}) {
    const inFlight = this.pollInFlight(now);
    if (this.manualRefreshing && !inFlight) this.manualRefreshing = false;
    const tip = refreshTooltip(this.limitsAt, now, inFlight);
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
        if (!this.manualRefreshing) cx.spawn(async (cx) => this.poll(cx, true));
      });
    if (this.manualRefreshing) {
      return btn
        .tooltip(tip)
        .child(svg("mods/workspace-chrome/spinner.svg").size(12).spin(900));
    }
    let icon = svg(`mods/${MOD}/refresh.svg`).size(12);
    if (rail && inFlight) {
      icon = icon.loop("opacity", { from: 0.35, to: 1, period: 1400 });
    }
    return btn
      .cursor_pointer()
      .hover((st) => st.bg(t.hover).text_color(t.foreground))
      .tooltip(tip)
      .child(icon);
  }

  render() {
    this.syncShared(Date.now());
    const t = theme();
    const width = sidebarWidth();
    const content = width < 160 ? this.renderRail(t) : this.renderExpanded(t);
    return v_flex()
      .size_full()
      .justify_center()
      .cursor_pointer()
      .hover((st) => st.bg(t.hover))
      .on_click(() => this.openDialog())
      .child(
        content.flex_none().w_full().on_size_change(({ height }) => {
          const id = props()?.block ?? MOD;
          const block = findNode(layout(), id);
          const px = Math.ceil(height / (settings()?.zoom ?? 1));
          if (block?.content?.mod === MOD && px > 0 && block.size?.px !== px) {
            run("layout.resize", { id, px });
          }
        }),
      );
  }

  renderExpanded(t) {
    const pools = this.pools;
    const now = Date.now();
    const wrap = v_flex()
      .id("aug-side")
      .px(14)
      .pt(6)
      .pb(14);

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
          .child(this.refreshButton(t, now)),
      );
    }

    const list = div()
      .relative()
      .w_full()
      .flex_none()
      .h(slotsHeight(pools.length, POOL_H, POOL_GAP))
      .my(2);
    for (const { item: pool, slot: i } of bySlotStable(pools)) {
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
      list.child(
        v_flex()
          .id(`aug-pool-${pool.id}`)
          .absolute()
          .left(0)
          .right(0)
          .h(POOL_H)
          .top(i * (POOL_H + POOL_GAP))
          .transition("top", REORDER_MOTION)
          .gap(5)
          .child(name.when(i === 0, (d) => d.pr(CONTROLS_W)))
          .child(
            h_flex()
              .gap(22)
              .pl(19)
              .child(this.windowHalf(t, pool, "5h", pool.short, now))
              .child(this.windowHalf(t, pool, "7d", pool.week, now)),
          ),
      );
    }
    // Controls pinned to the top line, outside the pools, so they never move on a reorder.
    const controls = h_flex()
      .absolute()
      .top(0)
      .right(0)
      .h(18)
      .gap(6)
      .items_center();
    this.appendControls(t, controls, now);
    return wrap.child(list.child(controls));
  }

  // Subtle status label ("Refreshing…" while a poll is in flight, else relative last-updated time) and refresh button.
  appendControls(t, line, now) {
    const status = sidebarStatus(this.limitsAt, now, this.pollInFlight(now));
    if (status) {
      line.child(
        div()
          .flex_none()
          .text_size(10.5)
          .text_color(t.dim)
          .child(status),
      );
    }
    line.child(this.refreshButton(t, now));
  }

  // One window of a pool: "5h  25%      2h 27m" header over a bar with an even-pace tick.
  windowHalf(t, pool, tag, ev, now) {
    const mono = monoFont();
    const faded = pool.stale || ev?.expired;
    const color = !ev || faded ? t.dim : levelColor(ev.level, t);
    const bar = ev
      ? this.barTrack(t, { ...ev, stale: faded }, 5, 9)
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
              .child(ev?.expired ? "reset" : fmtResetShort(ev?.resets, now)),
          ),
      )
      .child(bar);
  }

  renderRail(t) {
    const rows = this.rows;
    const now = Date.now();
    const mono = monoFont();
    const col = v_flex()
      .id("aug-rail")
      .items_center()
      .gap(3)
      .pb(8);

    if (!rows.length) {
      return col
        .child(div().text_size(11).text_color(t.dim).child("—"))
        .child(this.refreshButton(t, now, { rail: true }));
    }

    const shown = rows.slice(0, RAIL_MAX);
    const slots = div()
      .relative()
      .w_full()
      .flex_none()
      .h(slotsHeight(shown.length, RAIL_ROW_H, RAIL_GAP));
    for (const { item: row, slot: i } of bySlotStable(shown)) {
      slots.child(
        v_flex()
          .id(`aug-rail-${row.id}`)
          .absolute()
          .left(0)
          .right(0)
          .h(RAIL_ROW_H)
          .top(i * (RAIL_ROW_H + RAIL_GAP))
          .transition("top", REORDER_MOTION)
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
    return col.child(slots).child(this.refreshButton(t, now, { rail: true }));
  }
}
