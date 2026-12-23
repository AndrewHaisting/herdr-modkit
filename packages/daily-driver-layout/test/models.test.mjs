import test from "node:test";
import assert from "node:assert/strict";
import { modelInfo, modelLabel, modelName } from "../mods/daily-driver-sidebar/models.js";

test("shortens Claude model ids and keeps the rest", () => {
  assert.equal(modelName("claude-opus-5-6"), "opus-5.6");
  assert.equal(modelName("claude-haiku-4-5-20251001"), "haiku-4.5");
  assert.equal(modelName("claude-opus-4-20250514"), "opus-4");
  assert.equal(modelName("us.anthropic.claude-sonnet-5-6-v1:0"), "sonnet-5.6");
  assert.equal(modelName("claude-opus-5-6[1m]"), "opus-5.6");
  assert.equal(modelName("gpt-6.3-astra"), "gpt-6.3-astra");
  assert.equal(modelName("gpt-6"), "gpt-6");
  assert.equal(modelName("o9-mini"), "o9-mini");
});

test("reads Claude Code and Codex lines", () => {
  const claude = modelInfo(JSON.stringify({ type: "assistant", effort: "medium", message: { model: "claude-opus-5-6" } }));
  assert.equal(modelLabel(claude), "opus-5.6-medium");
  const codex = modelInfo(JSON.stringify({ type: "turn_context", payload: { model: "gpt-6.3-astra", effort: "low" } }));
  assert.equal(modelLabel(codex), "gpt-6.3-astra-low");
});

test("shows the model alone without an effort, and nothing without a model", () => {
  assert.equal(modelLabel(modelInfo(JSON.stringify({ type: "assistant", message: { model: "claude-haiku-5-5" } }))), "haiku-5.5");
  assert.equal(modelInfo(JSON.stringify({ type: "system", subtype: "compact_boundary" })), null);
  assert.equal(modelInfo(""), null);
  assert.equal(modelLabel(null), "");
});
