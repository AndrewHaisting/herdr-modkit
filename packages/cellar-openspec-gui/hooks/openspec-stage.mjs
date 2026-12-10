#!/usr/bin/env node
// Claude Code hook: labels this agent's Herdr terminal with the OpenSpec
// workflow it's running (openspec.stage, openspec.change), so the OpenSpec
// viewer can show it. Wire it to PreToolUse (matcher "Skill"),
// UserPromptSubmit, Stop and SessionEnd; see the package README.
//
// It never blocks or changes the agent's work: it prints nothing, always
// exits 0, and gives up on `hc` after 2 seconds.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  stageForSkill, slashCommand, pickChange, STAGE_LABEL, CHANGE_LABEL,
} from "../mods/cellar-openspec-gui/stage.js";

const CLEAR = [`${STAGE_LABEL}=`, `${CHANGE_LABEL}=`];

async function readStdin() {
  let s = "";
  for await (const chunk of process.stdin) s += chunk;
  return s;
}

/** The nearest folder at or above `cwd` that holds `openspec/`. */
function openspecRoot(cwd) {
  let dir = cwd;
  for (;;) {
    try { if (statSync(join(dir, "openspec")).isDirectory()) return dir; } catch {}
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** Active change folder names under the session's OpenSpec root. */
function changeNames(cwd) {
  const root = cwd && openspecRoot(cwd);
  const dir = root && join(root, "openspec", "changes");
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== "archive")
    .map((e) => e.name);
}

/** The label arguments for a workflow at `stage`, naming a change if `args` does. */
function startLabels(stage, args, cwd) {
  const change = pickChange(args, changeNames(cwd));
  return [`${STAGE_LABEL}=${stage}`, `${CHANGE_LABEL}=${change ?? ""}`];
}

/** What to label for one hook event: label arguments, or null to leave them. */
function labelsFor(ev) {
  switch (ev?.hook_event_name) {
    case "PreToolUse": {
      if (ev.tool_name !== "Skill") return null;
      const stage = stageForSkill(ev.tool_input?.skill);
      return stage ? startLabels(stage, ev.tool_input?.args, ev.cwd) : null;
    }
    case "UserPromptSubmit": {
      const cmd = slashCommand(ev.prompt);
      const stage = cmd && stageForSkill(cmd.name);
      return stage ? startLabels(stage, cmd.args, ev.cwd) : CLEAR;
    }
    case "Stop":
    case "SessionEnd":
      return CLEAR;
    default:
      return null;
  }
}

async function main() {
  const terminal = process.env.HC_TERMINAL_ID;
  if (!terminal) return;
  const ev = JSON.parse(await readStdin());
  const labels = labelsFor(ev);
  if (!labels) return;
  await new Promise((resolve) => {
    execFile("hc", ["label", terminal, ...labels], { timeout: 2000 }, () => resolve());
  });
}

main().catch(() => {}).finally(() => process.exit(0));
