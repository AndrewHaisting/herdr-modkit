import test from "node:test";
import assert from "node:assert/strict";
import { modelInfo, modelLabel, modelName, nextModel } from "../mods/daily-driver-sidebar/models.js";

test("shortens Claude model ids", () => {
  assert.equal(modelName("claude-opus-5-6"), "opus-5.6");
  assert.equal(modelName("claude-haiku-4-5-20251001"), "haiku-4.5");
  assert.equal(modelName("claude-opus-4-20250514"), "opus-4");
  assert.equal(modelName("us.anthropic.claude-sonnet-5-6-v1:0"), "sonnet-5.6");
  assert.equal(modelName("claude-opus-5-6[1m]"), "opus-5.6");
});

test("puts named GPT variants before the version and preserves other ids", () => {
  assert.equal(modelName("gpt-6.3-astra"), "astra-6.3");
  assert.equal(modelName("openai/gpt-6.1-sol"), "sol-6.1");
  assert.equal(modelName("gpt-5-codex-mini"), "codex-mini-5");
  assert.equal(modelName("gpt-6.3"), "gpt-6.3");
  assert.equal(modelName("gpt-6"), "gpt-6");
  assert.equal(modelName("o9-mini"), "o9-mini");
});

test("reads Claude Code and Codex lines", () => {
  const claude = modelInfo(JSON.stringify({ type: "assistant", effort: "medium", message: { model: "claude-opus-5-6" } }));
  assert.equal(modelLabel(claude), "opus-5.6-medium");
  const codex = modelInfo(JSON.stringify({ type: "turn_context", payload: { model: "gpt-6.3-astra", effort: "medium" } }));
  assert.equal(modelLabel(codex), "astra-6.3-medium");
});

test("an explicit effort overrides an embedded effort", () => {
  assert.equal(modelLabel({ model: "gemini-4-neon-high", effort: "medium" }), "neon-4-medium");
});

test("shows the model alone without an effort, and nothing without a model", () => {
  assert.equal(modelLabel(modelInfo(JSON.stringify({ type: "assistant", message: { model: "claude-haiku-5-5" } }))), "haiku-5.5");
  assert.equal(modelInfo(JSON.stringify({ type: "system", subtype: "compact_boundary" })), null);
  assert.equal(modelInfo(""), null);
  assert.equal(modelLabel(null), "");
});

test("keeps the model through a compaction, not into another session", () => {
  const at = { kind: "claude", pid: "1", session: "a" };
  const last = nextModel(undefined, { ...at, info: { model: "claude-opus-5-6", effort: "medium" } });
  const label = (seen) => modelLabel(nextModel(last, { ...at, ...seen }));
  assert.equal(label({}), "opus-5.6-medium");
  assert.equal(label({ session: "" }), "opus-5.6-medium"); // the lookup failed
  assert.equal(label({ session: "b" }), "");
  assert.equal(label({ pid: "2", session: "" }), "");
  assert.equal(label({ kind: "codex", session: "" }), "");
  assert.equal(label({ session: "b", info: { model: "claude-haiku-5-5", effort: null } }), "haiku-5.5");
});
