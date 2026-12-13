export function quotaInfo(w, state, pr, cutoff = null) {
  if (!w?.ev || w.ev.expired || state === "out") return null;
  if (w.resetUnknown) return { title: "Usage", text: "The provider hasn’t reported a reset time." };

  if (cutoff) return {
    title: "Weekly limit first",
    text: "The line marks the projected weekly limit. Shading shows the wait within this window.",
  };

  const weekly = w.key === "7d";
  const source = "activity across all providers on this device";
  if (state === "ok") {
    const text = w.rhythm
      ? `Follows your usual weekly pattern based on ${source}.`
      : weekly ? "Spreads your quota evenly across the week."
      : "Spreads your quota evenly across this window.";
    return { title: "Pace line", text };
  }

  if (pr?.capped) {
    const text = w.rhythm
      ? `At this pace, you’ll run out before reset. Your usual active hours are estimated across all providers on this device.`
      : "If your current pace continues, you’ll hit the limit before reset.";
    return { title: "Projected to run out", text };
  }

  const title = state === "hot" ? "Almost gone" : "Running tight";
  const balance = state === "hot" ? "Very little quota remains." : "There’s little room for extra usage.";
  if (!pr) return { title, text: `${balance} It’s too early to forecast.` };
  const text = w.rhythm
    ? `${balance} The forecast uses ${source}.`
    : `${balance} At this pace, it should last until reset.`;
  return { title, text };
}
