import { HOUR_MS, WEEK_MS } from "./pace.js";

const slot = d => d.getDay() * 24 + d.getHours();

// Count each active local hour once across all providers, even for concurrent sessions.
export function learnWeek(rows, now) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 28);
  const hours = new Set();
  for (const r of rows) {
    if (r.t == null || r.t < +start || r.t >= +today) continue;
    if (r.cost > 0 || r.T > 0) hours.add(r.t);
  }
  if (hours.size < 12) return null;
  const bins = Array(168).fill(0);
  const days = new Set();
  for (const t of hours) {
    const d = new Date(t);
    days.add(d.getDate() + 31 * d.getMonth());
    const age = (+today - t) / WEEK_MS;
    bins[slot(d)] += Math.pow(0.75, age);
  }
  if (days.size < 5) return null;
  const span = (+today - Math.min(...hours)) / WEEK_MS;
  if (span < 1) return null;

  // Blend nearby hours and the everyday pattern into each weekday.
  const mean = bins.reduce((a,b) => a+b, 0) / 168;
  const daily = Array(24).fill(0);
  const smooth = bins.map((n,i) => {
    const v = (bins[(i+167)%168] + 2*n + bins[(i+1)%168]) / (4*mean);
    daily[i%24] += v/7;
    return v;
  });
  const confidence = Math.min(0.9, span/4, days.size/16);
  return smooth.map((v,i) => {
    const typical = confidence*v + (1-confidence)*daily[i%24];
    return { rate: 1-confidence + confidence*typical };
  });
}

// Integrate in elapsed time but look up local hours, including across DST.
export function weeklyRhythm(w, profile) {
  if (!profile || w.windowMs !== WEEK_MS || w.now < w.start || w.now >= w.resets) return null;
  const pace = [[w.start, 0]];
  let total = 0, elapsed = 0;
  for (let t = w.start; t < w.resets;) {
    const d = new Date(t);
    const { rate } = profile[slot(d)];
    const next = Math.min(w.resets, t + HOUR_MS - (d.getMinutes()*60000 + d.getSeconds()*1000 + d.getMilliseconds()));
    total += rate * (next-t);
    elapsed += rate * Math.max(0, Math.min(next,w.now)-t);
    pace.push([next,total]);
    t = next;
  }
  for (const p of pace) p[1] = 100*p[1]/total;
  const result = { pace, forecast: null };
  if (w.pct >= 100 || w.now-w.start < WEEK_MS*0.15 || elapsed/total < 0.05) return result;
  const pj = w.pct * total/elapsed;
  const path = [[w.now,w.pct]];
  for (const [t,p] of pace) {
    if (t <= w.now) continue;
    const y = t === w.resets ? pj : p*pj/100;
    if (y >= 100 && pj > 100) {
      const [prev,used] = path[path.length-1];
      const at = prev + (t-prev)*(100-used)/(y-used);
      path.push([at,100]);
      result.forecast = { path, pj, capped:true, at, x:100*(at-w.start)/WEEK_MS, y:100 };
      return result;
    }
    path.push([t,y]);
  }
  result.forecast = { path, pj, capped:false, x:100, y:pj };
  return result;
}
