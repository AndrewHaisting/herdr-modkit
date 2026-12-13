import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agentIcon } from "./glance.js";
import { chart, fade, quotaDuration, resetText, tone, usedUpText } from "./quota-chart.js";
import { laneLevel, projection, weeklyCutoff } from "./quota-forecast.js";
import { quotaInfo } from "./quota-info.js";

let hoveredInfo = null;

function card(pool, weekly, t, now) {
  const w = weekly ? pool.week : pool.fiveHour;
  const duration = weekly ? "Weekly" : "5H";
  const id = `quota-${pool.id}-${duration}`;
  const pr = projection(w, weekly);
  const cutoff = weekly ? null : weeklyCutoff(w, pr, pool.week);
  const state = laneLevel(w, pr);
  const verdict = { hot: "almost gone", tight: "running tight", ok: "on pace" };
  const status = !w ? (weekly ? "No weekly limit" : "No 5-hour limit")
    : w.ev.expired ? "awaiting update"
    : state === "out" ? usedUpText(w, weekly)
    : w.resetUnknown ? "reset time unavailable"
    : cutoff ? `Weekly limit in ${quotaDuration(cutoff.at - now)}`
    : pr?.capped ? `runs out in ${quotaDuration(pr.at - w.now)}`
    : `${verdict[state]} · ${resetText(w)}`;
  const color = pool.subdued || !w ? t.dim : cutoff ? tone("hot", t)
    : w.ev.expired || state === "ok" ? t.muted : tone(state, t);
  const box = v_flex().relative().flex_1().min_w(0).rounded(10).border_1().border_color(t.border)
    .bg(fade(t.foreground, 0.025)).px(16).py(14);
  const head = h_flex().items_center().gap(9)
    .child(h_flex().min_w(0).items_center().gap(7)
      .child(agentIcon(pool.agent, 14))
      .child(div().min_w(0).truncate().text_size(14).font_semibold()
        .child(pool.sub ? `${pool.title} · ${pool.sub}` : pool.title)))
    .child(div().flex_none().text_size(13).font_semibold().text_color(t.muted).child(duration))
    .child(div().flex_1())
    .child(div().min_w(0).truncate().text_right().text_size(13).text_color(color).child(status));
  const info = quotaInfo(w, state, pr, cutoff);
  if (info) {
    const active = hoveredInfo === id;
    const iconColor = active ? t.foreground : t.muted;
    head.child(div().size(18).flex_none().id(id)
      .accessibility_label(`${info.title}. ${info.text}`)
      .flex().items_center().justify_center()
      .child(div().size(11).rounded(6).border_1().border_color(iconColor)
        .flex().items_center().justify_center().text_size(8).font_semibold().text_color(iconColor).child("i"))
      .on_hover((over, cx) => {
        if (!over && hoveredInfo !== id) return;
        hoveredInfo = over ? id : null;
        cx.notify();
      }));
  }
  box.child(head).child(div().w_full().mt(12)
    .child(chart(w, { t, pr, cutoff, days: weekly, markerId: `${id}-marker`, now, subdued: pool.subdued })));
  if (info && hoveredInfo === id) {
    box.child(v_flex().absolute().right(14).top(35).w(300).max_w("92%").gap(4).px(12).py(9)
      .bg(t.chrome).border_1().border_color(t.border).rounded(7).shadow_sm()
      .child(div().text_size(12).font_semibold().child(info.title))
      .child(div().w_full().text_size(12).text_color(t.muted).child(info.text)));
  }
  return box;
}

export function quotaCards(pools, t, now) {
  const list = v_flex().gap(12);
  for (const pool of pools) {
    list.child(h_flex().w_full().gap(12)
      .child(card(pool, false, t, now)).child(card(pool, true, t, now)));
  }
  return list;
}
