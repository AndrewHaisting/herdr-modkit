#!/bin/bash
# Antigravity hook: record the active linked git worktree for this Herdr terminal
# ($HC_TERMINAL_ID) so daily-driver-sidebar can show the worktree's branch and diff even
# though agy keeps its process cwd at the repo root.
#
# State: ${XDG_STATE_HOME:-~/.local/state}/herdr-agent-cwd/<terminal-id>

set -u

done_exit() {
  printf '{}\n'
  exit 0
}

[ -n "${HC_TERMINAL_ID:-}" ] || done_exit
command -v jq >/dev/null 2>&1 || done_exit
command -v git >/dev/null 2>&1 || done_exit

STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/herdr-agent-cwd"
SAFE_ID="${HC_TERMINAL_ID//[^a-zA-Z0-9._-]/_}"
STATE_FILE="$STATE_DIR/$SAFE_ID"

# Keep the path-only file compatible with agent-usage-gui.
DETAIL_DIR="${STATE_DIR}-evidence"
DETAIL_FILE="$DETAIL_DIR/$SAFE_ID"
input=$(cat)

extract_cmd_paths() {
  python3 - "$1" <<'PY' 2>/dev/null
import shlex, sys, re
cmd = sys.argv[1]
seen = []
def add(p):
    p = p.strip().strip('"\'')
    if p and p not in seen:
        seen.append(p)

# Split on shell control operators so we can inspect each simple command.
for seg in re.split(r'\s*(?:&&|\|\||;|\||\n)\s*', cmd):
    seg = seg.strip()
    if not seg:
        continue
    try:
        toks = shlex.split(seg)
    except ValueError:
        toks = seg.split()
    if not toks:
        continue
    if toks[0] == 'cd' and len(toks) >= 2:
        t = toks[1]
        if t not in ('-', '~'):
            add(t)
    elif toks[0] == 'git':
        i = 1
        while i < len(toks):
            if toks[i] == '-C' and i + 1 < len(toks):
                add(toks[i + 1])
                i += 2
                continue
            if toks[i] == 'worktree' and i + 1 < len(toks) and toks[i + 1] == 'add':
                j = i + 2
                while j < len(toks):
                    if toks[j] in ('-b', '-B', '--reason'):
                        j += 2
                        continue
                    if toks[j].startswith('-'):
                        j += 1
                        continue
                    add(toks[j])
                    break
                break
            i += 1
    for t in toks:
        if 'worktrees/' in t or '.claude/worktrees/' in t:
            add(t)

for p in seen:
    print(p)
PY
}

run() {
  mkdir -p "$STATE_DIR"
  local event base_cwd tool_name
  event=$(jq -r '.hookEventName // empty' <<<"$input" 2>/dev/null)

  # Fresh session in this terminal: clear any stale worktree from a prior run.
  if [ "$event" = "SessionStart" ]; then
    rm -f "$STATE_FILE" "$DETAIL_FILE"
    return
  fi

  # If the previously recorded worktree was removed, clear it.
  if [ -f "$STATE_FILE" ]; then
    local prev
    prev=$(cat "$STATE_FILE" 2>/dev/null || true)
    if [ -n "$prev" ] && [ ! -d "$prev" ]; then
      rm -f "$STATE_FILE" "$DETAIL_FILE"
    fi
  fi

  base_cwd=$(jq -r '.cwd // empty' <<<"$input" 2>/dev/null)
  tool_name=$(jq -r '.toolCall.name // empty' <<<"$input" 2>/dev/null)

  local candidates=()
  case "$tool_name" in
    edit_file|write_file)
      local p
      p=$(jq -r '.toolCall.args.Path // .toolCall.args.path // empty' <<<"$input" 2>/dev/null)
      [ -n "$p" ] && candidates+=("$p")
      ;;
    run_command)
      local cmd
      cmd=$(jq -r '.toolCall.args.CommandLine // .toolCall.args.command // empty' <<<"$input" 2>/dev/null)
      [ -n "$cmd" ] || return
      # Extract candidate paths from cd, git -C, git worktree add, or any token mentioning worktrees/.
      while IFS= read -r tok; do
        [ -n "$tok" ] && candidates+=("$tok")
      done < <(extract_cmd_paths "$cmd")
      ;;
    *)
      return
      ;;
  esac

  [ "${#candidates[@]}" -gt 0 ] || return

  local base_common=""
  if [ -n "$base_cwd" ] && [ -d "$base_cwd" ]; then
    base_common=$(git -C "$base_cwd" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)
  fi

  local cand dir top common
  for cand in "${candidates[@]}"; do
    # Expand leading ~
    case "$cand" in
      "~/"*) cand="$HOME/${cand#~/}" ;;
    esac
    # Resolve relative paths against agy's cwd
    if [[ "$cand" != /* ]] && [ -n "$base_cwd" ]; then
      cand="$base_cwd/$cand"
    fi
    if [ -d "$cand" ]; then
      dir="$cand"
    elif [ -d "$(dirname "$cand")" ]; then
      dir="$(dirname "$cand")"
    else
      continue
    fi
    top=$(git -C "$dir" rev-parse --path-format=absolute --show-toplevel 2>/dev/null || true)
    common=$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)
    [ -n "$top" ] && [ -n "$common" ] || continue
    # Linked worktree only: its git-common-dir differs from <top>/.git
    [ "$common" != "$top/.git" ] || continue
    # If agy was launched in a git repo, only track worktrees of that same repo.
    if [ -n "$base_common" ] && [ "$common" != "$base_common" ]; then
      continue
    fi
    local tmp="$STATE_FILE.tmp.$$"
    local detail_tmp="$DETAIL_FILE.tmp.$$"
    if mkdir -p "$DETAIL_DIR" && jq -cn --arg root "$top" --arg source "$tool_name" --arg path "$cand" \
        '{root:$root,source:$source,path:$path}' >"$detail_tmp"; then
      mv -f "$detail_tmp" "$DETAIL_FILE"
    else
      rm -f "$detail_tmp" "$DETAIL_FILE"
    fi
    printf '%s\n' "$top" >"$tmp" && mv -f "$tmp" "$STATE_FILE"
    return
  done
}

if [ -n "${HERDR_WORKTREE_CWD_SYNC:-}" ]; then
  run
  done_exit
fi

( run ) </dev/null >/dev/null 2>&1 &
disown 2>/dev/null || true
done_exit
