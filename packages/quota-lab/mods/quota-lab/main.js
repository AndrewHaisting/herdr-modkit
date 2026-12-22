import { View, div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { appHome, checking, exec, theme, closeOverlay, props } from "herdr";
import { tokens, findings } from "./summary.js";
import { nodeRunner } from "./node.js";

const runNode = nodeRunner(exec);

const text = (label, color, size = 13) => div().text_size(size).text_color(color).child(label);
const note = (label, t) => text(label, t.muted, 12).w_full();
const row = () => h_flex().w_full().items_center().gap(8).px(12).py(8);
const cell = (label, color, width) => text(label, color, 12).w(width).text_right().flex_none();
const title = (label, t) => text(label, t.foreground, 15).font_semibold();

function estimates(doc, t) {
  const table = v_flex().border_1().border_color(t.border).rounded(8);
  table.child(row().bg(t.chrome)
    .child(text("Quota pool", t.muted, 12).flex_1())
    .child(cell("Used", t.muted, 55)).child(cell("Tokens left", t.muted, 108))
    .child(cell("Middle 50%", t.muted, 140)).child(cell("Capacity", t.muted, 85))
    .child(cell("Output / 1%", t.muted, 92)).child(cell("Samples", t.muted, 66))
    .child(cell("Test error", t.muted, 72)));
  for (const w of doc.windows) {
    const span = w.window === "week" ? "Weekly" : (w.span / 3600000) + "h";
    const ready = w.remaining != null;
    const ago = Math.max(0, Math.floor((doc.now - w.at) / 60000));
    const age = ago >= 60 ? Math.floor(ago / 60) + "h ago" : ago ? ago + "m ago" : "just now";
    table.child(row().border_t_1().border_color(t.border)
      .child(v_flex().flex_1().min_w(0)
        .child(text(w.name, t.foreground).font_semibold().truncate())
        .child(text(span + " · " + age, t.muted, 11)))
      .child(cell(w.pct + "%", t.foreground, 55))
      .child(cell(w.pct === 100 ? "0" : ready ? "≈ " + tokens(w.remaining) : "Learning", ready ? t.accent : t.muted, 108).font_semibold())
      .child(cell(ready ? tokens(w.low) + " – " + tokens(w.high) : "—", t.muted, 140))
      .child(cell(tokens(w.capacity), t.foreground, 85))
      .child(cell(tokens(w.outputPerPoint), t.foreground, 92))
      .child(cell(ready ? String(w.count) : w.count + " / 3", t.muted, 66))
      .child(v_flex().w(72).flex_none()
        .child(cell(w.error == null ? "—" : Math.round(w.error * 100) + "%", t.muted, 72))
        .when(Boolean(w.tests), d => d.child(text(w.tests + (w.tests === 1 ? " test" : " tests"), t.muted, 11).text_right()))));
  }
  if (!doc.windows.length) table.child(row().child(note("No active quota readings yet.", t)));
  return table;
}

function activity(doc, t) {
  const table = v_flex().border_1().border_color(t.border).rounded(8);
  const max = Math.max(1, ...doc.usage.map(u => u.input + u.cached + u.output));
  table.child(row().bg(t.chrome).child(text("Source", t.muted, 12).flex_1())
    .child(cell("Input", t.muted, 95)).child(cell("Cache", t.muted, 95))
    .child(cell("Output", t.muted, 95)).child(cell("Total", t.muted, 95)));
  for (const u of doc.usage) {
    const total = u.input + u.cached + u.output;
    const bar = h_flex().h(6).flex_1().rounded(3).bg(t.chrome).overflow_hidden();
    for (const [n, color] of [[u.input, t.foreground], [u.cached, t.dim], [u.output, t.accent]]) {
      if (n > 0) bar.child(div().h_full().w((100 * n / max).toFixed(3) + "%").bg(color));
    }
    table.child(row().border_t_1().border_color(t.border)
      .child(text(u.name, t.foreground).w(174).truncate()).child(bar)
      .child(cell(tokens(u.input), t.foreground, 95)).child(cell(tokens(u.cached), t.muted, 95))
      .child(cell(tokens(u.output), t.accent, 95)).child(cell(tokens(total), t.foreground, 95).font_semibold()));
  }
  if (!doc.usage.length) table.child(row().child(note("No local usage in the last seven days.", t)));
  return table;
}

export default class QuotaLab extends View {
  init(_props, cx) {
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.overlay = props()?.overlay;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(60000, cx => this.refresh(cx));
  }

  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.notify();
    cx.spawn(async cx => {
      try {
        const file = appHome() + "/mods/quota-lab/report.mjs";
        const result = await runNode([file], { timeout: 45000 });
        if (result.code !== 0) throw new Error(result.stderr || "Usage scan failed");
        this.doc = JSON.parse(result.stdout);
        this.error = null;
      } catch (error) {
        this.error = String(error.message ?? error).split("\n")[0];
      } finally {
        this.busy = false;
        cx.notify();
      }
    });
  }

  render() {
    const t = theme(), doc = this.doc;
    const body = v_flex().gap(10).w_full();
    if (this.error) body.child(note(this.error, t));
    if (!doc && this.busy) body.child(note("Matching quota readings with local usage…", t));
    if (doc) {
      body.child(v_flex().w_full().gap(5).rounded(8).bg(t.chrome).px(14).py(12)
        .child(text("What we collect", t.accent, 12).font_semibold())
        .child(note("Quota Lab keeps 28 days of quota percentages, timestamps, reset times and plan details on this device. It matches changes to input, output and cache counts in local logs. Quota history contains no messages or code.", t))
        .child(text("What we are trying to learn", t.accent, 12).font_semibold().mt(4))
        .child(note("How many output tokens do you get per 1% of quota across providers? How accurately can we predict how many tokens you have left before you hit your 5-hour or weekly limit?", t))
        .child(text("What we know so far", t.accent, 12).font_semibold().mt(4))
        .child(text(findings(doc.windows), t.foreground).w_full()));
      body.child(title("Estimated tokens at your recent usage mix", t).mt(6))
        .child(estimates(doc, t))
        .child(note("Each sample spans at least 2 percentage points. Estimates use the median of the last 12 samples and start after 3.", t))
        .child(note("The range uses the middle half of observed rates. Test error is the median absolute percentage error on later samples.", t));
      if (doc.agyError) body.child(note("Antigravity limits are unavailable.", t));
      body.child(title("Local activity · last 7 days", t).mt(14))
        .child(activity(doc, t))
        .child(note("Totals include cache reads and writes. OpenCode activity is separate because the paying account is unknown.", t));
      if (doc.openCodeError) body.child(note("Could not read OpenCode usage from the local database.", t));
    }
    return v_flex().size_full().bg(t.surface).track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && this.overlay) {
          cx.stop_propagation();
          closeOverlay(this.overlay);
        }
      })
      .child(h_flex().items_center().gap(12).px(22).py(16).border_b_1().border_color(t.border)
        .child(text("Quota Lab", t.foreground, 20).font_semibold())
        .child(text("PROTOTYPE", t.accent, 10).font_semibold())
        .child(div().flex_1())
        .child(text(this.busy ? "Updating…" : "Refresh", t.foreground).id("lab-refresh")
          .px(10).py(5).rounded(6).bg(t.chrome).cursor_pointer().on_click((_, cx) => this.refresh(cx))))
      .child(v_flex().id("lab-scroll").flex_1().min_h(0).overflow_y_scroll()
        .track_scroll(this.scroll).px(22).py(16).child(body));
  }
}
