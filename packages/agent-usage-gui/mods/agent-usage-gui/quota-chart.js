import { laneLevel } from "./quota-forecast.js";
import { div, PathBuilder } from "gpui-kit";
import { HOUR_MS, levelColor, fmtDuration, fmtReset } from "./pace.js";

let hoveredLimit = null;

export const clamp = (v) => Math.max(0, Math.min(100, v));
export const P = (v) => `${clamp(v).toFixed(2)}%`;

export function fade(hex, alpha) {
  if (typeof hex !== "string" || !hex.startsWith("#") || (hex.length !== 7 && hex.length !== 9)) return hex;
  const v = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16);
  return hex.slice(0, 7) + (v.length < 2 ? "0" + v : v);
}

/** Level colour, green included: colour is the at-a-glance read. */
export const tone = (level, t) => levelColor(level, t);

export function quotaDuration(ms) {
  if (ms < 60000) return "<1min";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes}min`;
  if (minutes >= 1440) return fmtDuration(ms);
  return `${Math.floor(minutes / 60)}h` + (minutes % 60 ? ` ${minutes % 60}m` : "");
}

function elapsedLabel(ms) {
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  return `${quotaDuration(ms)} ago`;
}

function quotaClock(ms, hourOnly = false) {
  const date = new Date(ms);
  const h = date.getHours();
  const minutes = hourOnly ? "" : `:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${h % 12 || 12}${minutes}${h < 12 ? "am" : "pm"}`;
}

export function usedUpText(w, days) {
  if (w.resetUnknown) return "used up";
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const day = days ? ` ${weekday[new Date(w.resets).getDay()]}` : "";
  return `used up · resets${day} at ${quotaClock(w.resets)}`;
}

function quotaReset(ms, now) {
  const text = fmtReset(ms, now) ?? "?";
  return text.replace(/\d{2}:\d{2}$/, () => quotaClock(ms));
}

export const layer = (path, color) => globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();

function thin(pts, n) {
  if (pts.length <= n) return pts;
  const out = [];
  const step = (pts.length - 1) / (n - 1);
  for (let i = 0; i < n - 1; i++) out.push(pts[Math.round(i * step)]);
  out.push(pts[pts.length - 1]);
  return out;
}

export function chart(w, { t, pr, cutoff, days, markerId, now, subdued }) {
  const h = 80;
  const usable = w?.series != null;
  const rhythm = usable && days && w.rhythm;
  const exhausted = usable && w.usedUpAt != null;
  const lv = laneLevel(w, pr);
  const c = subdued ? t.dim : tone(lv, t);
  const box = div().relative().w_full().h(h);
  box.child(div().absolute().top(0).left(0).size_full().rounded(3).bg(fade(t.foreground, 0.035)));
  if (!usable) return div().h(h + 20).child(box);
  const X = (ms) => ((ms - w.start) / w.windowMs) * 100;
  const Y = (pct) => 100 - clamp(pct);
  const xNow = clamp(X(exhausted ? w.usedUpAt : w.now));
  const waitAt = exhausted ? w.usedUpAt : cutoff ? cutoff.at : pr?.capped ? pr.at : null;
  const waitStart = waitAt == null ? 100 : clamp(X(waitAt));
  const pts = thin(w.series ?? [], 48).map((s) => [P(X(s.t)), P(Y(s.pct))]);
  if (!pts.length) pts.push([P(0), P(100)], [P(xNow), P(Y(w.pct))]);

  const warning = cutoff && !subdued ? tone("hot", t) : c;
  if (waitAt != null) {
    const waitEnd = cutoff ? X(cutoff.until) : 100;
    box.child(div().absolute().left(P(waitStart)).right(P(100 - waitEnd)).top(0).bottom(0).bg(fade(warning, 0.09)));
  }
  const axis = div().relative().w_full().h(20);
  const weekday = (ms) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(ms).getDay()];
  // Clip fixed time bands to the plot and the start of any wait.
  const stripe = (start, end) => {
    const left = clamp(X(start));
    const right = Math.min(waitStart, clamp(X(end)));
    if (right > left) box.child(div().absolute().top(0).bottom(0).left(P(left))
      .w(P(right - left)).bg(fade(t.foreground, 0.04)));
    if (start >= w.start && start <= w.resets) {
      axis.child(div().absolute().left(P(left)).top(0).w(1).h(4).bg(fade(t.foreground, 0.16)));
    }
  };
  const tick = (x, text) => {
    const label = div().absolute().top(4).left(P(x)).w(36).text_size(11).text_color(t.muted);
    if (x > 95) label.ml(-36).text_right();
    else if (x >= 5) label.ml(-18).text_center();
    axis.child(label.child(text));
  };
  box.child(div().absolute().bottom(0).left(0).w_full().h(1).bg(fade(t.foreground, 0.13)));
  if (!days) {
    const offset = new Date(w.start).getTimezoneOffset() * 60_000;
    const hour = Math.floor((w.start - offset) / HOUR_MS) * HOUR_MS + offset;
    for (let ms = hour; ms <= w.resets; ms += HOUR_MS) {
      const shaded = new Date(ms).getHours() % 2 === 1;
      stripe(ms, shaded ? ms + HOUR_MS : ms);
      if (ms >= w.start) tick(X(ms), quotaClock(ms, true));
    }
  }
  if (days) {
    const date = new Date(w.start);
    date.setHours(0, 0, 0, 0);
    while (date.getTime() < w.resets) {
      const m = date.getTime();
      date.setDate(date.getDate() + 1);
      const from = Math.max(m, w.start);
      const to = Math.min(date.getTime(), w.resets);
      stripe(m, new Date(m).setHours(8, 0, 0, 0));
      if (X(to) - X(from) >= 8) tick(X((from + to) / 2), weekday(m));
    }
  }
  const coords = ([t,p]) => [P(X(t)), P(Y(p))];
  if (rhythm && waitStart > 0) {
    const pace = rhythm.pace.filter(([t]) => X(t) < waitStart);
    const next = rhythm.pace[pace.length];
    const [prev, pct] = pace[pace.length - 1];
    const end = waitAt ?? w.resets;
    pace.push([end, pct + (next[1]-pct)*(end-prev)/(next[0]-prev)]);
    box.child(layer(PathBuilder.stroke(1).add_polygon(thin(pace, 64).map(coords), false).dash_array([2,4]).build(), fade(t.dim, 0.7)));
  } else if (waitStart > 0) box.child(layer(PathBuilder.stroke(1).move_to(P(0), P(100)).line_to(P(waitStart), P(100 - waitStart)).dash_array([2, 4]).build(), fade(t.dim, 0.7)));
  box.child(layer(PathBuilder.fill().add_polygon([[P(0), P(100)], ...pts, [P(xNow), P(100)]], true).build(), fade(c, 0.22)));
  box.child(layer(PathBuilder.stroke(1.5).add_polygon(pts, false).build(), c));
  if (pr) {
    const line = PathBuilder.stroke(1.2);
    if (pr.path) line.add_polygon(thin(pr.path, 64).map(coords), false);
    else line.move_to(P(xNow), P(Y(w.pct))).line_to(P(cutoff ? waitStart : pr.x), P(Y(cutoff?.y ?? pr.y)));
    box.child(layer(line.dash_array([3, 3]).build(), fade(c, 0.85)));
    if (cutoff) {
      box.child(div().absolute().left(P(waitStart)).top(0).bottom(0).w(2).ml(-1).bg(warning));
    } else if (pr.capped) box.child(div().absolute().left(P(pr.x)).top(0).size(9).ml(-4.5).mt(-4.5).rounded(5).border_2().border_color(c).bg(t.background ?? t.chrome));
  }
  box.child(div().absolute().left(P(xNow)).top(P(Y(w.pct))).size(6).ml(-3).mt(-3).rounded(3).bg(c));
  if (waitAt != null) {
    const waitUntil = cutoff?.until ?? w.resets;
    const wait = div().absolute().right(5).bottom(4).px(4).rounded(3)
      .text_size(10.5).text_color(warning).child(`${quotaDuration(waitUntil - (exhausted ? now : waitAt))} wait`);
    if (cutoff) wait.right(P(100 - X(waitUntil))).mr(5);
    if (waitStart > 76 || cutoff) wait.bg(t.background ?? t.chrome);
    box.child(wait);
    // Give the marker a larger pointer target without enlarging the visible mark.
    const time = exhausted ? elapsedLabel(now - waitAt)
      : days ? `${weekday(waitAt)} ${quotaClock(waitAt)}` : quotaClock(waitAt);
    const tip = cutoff ? `Weekly limit projected at ${time}` : exhausted ? `used up ${time}` : `Projected to run out at ${time}`;
    box.child(div().id(markerId).absolute().left(P(waitStart)).top(-10).ml(-10).w(20).h(cutoff ? h + 10 : 20)
      .accessibility_label(tip)
      .on_hover((over, cx) => {
        if (!over && hoveredLimit !== markerId) return;
        hoveredLimit = over ? markerId : null;
        cx.notify();
      }));
    if (hoveredLimit === markerId) {
      // Keep the popover clear of the marker hit area.
      const popover = div().absolute().top(13).flex().flex_row().items_center().gap(6)
        .rounded(6).border_1().border_color(t.border).bg(t.chrome).shadow_sm().px(8).py(5)
        .child(div().text_size(11).text_color(t.muted).child(cutoff ? "Weekly limit" : exhausted ? "used up" : "runs out"))
        .child(div().text_size(12).font_semibold().text_color(warning).child(time));
      if (waitStart > 50) popover.right(P(100 - waitStart)).mr(cutoff ? 12 : -6);
      else popover.left(P(waitStart)).ml(cutoff ? 12 : -6);
      box.child(popover);
    }
  }
  return div().w_full().h(h + 20).flex().flex_col().child(box).child(axis);
}

export const resetText = (w) => `resets ${quotaReset(w.resets, w.now)}`;
