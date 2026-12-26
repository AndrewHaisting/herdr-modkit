"""Resolve local Codex and Claude activity from the sidebar's matched session log."""
import json
import os
import re
import shlex
import subprocess
import sys
from functools import lru_cache
from urllib.parse import unquote, urlsplit


def command_targets(command, cwd):
    # Interpret simple path assignments within this command only. Never run log text.
    if not isinstance(command, str):
        return
    variables = {"PWD": cwd, "HOME": os.path.expanduser("~")}
    paths = []
    # Keep only the shell prefix. A heredoc can contain arbitrary examples.
    lexer = shlex.shlex(command.partition("<<")[0], posix=True, punctuation_chars=";&|\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    # shlex normally consumes the newline after a comment, joining two commands.
    lexer.commenters = ""
    words = []
    comment = False
    try:
        for token in lexer:
            if "\n" in token:
                comment = False
            elif token.startswith("#"):
                comment = True
            if not comment:
                words.append(token)
    except ValueError:
        pass  # Keep complete tokens preceding a truncated quote.
    for i, word in enumerate(words):
        if i and not re.fullmatch(r"[;&|\n]+", words[i-1]):
            continue
        assignment = re.fullmatch(r"([A-Za-z_]\w*)=(.*)", word)
        if assignment:
            value = assignment[2]
        elif word == "cd" and i+1 < len(words):
            value = words[i+1]
            if value in ("--", "-P", "-L") and i+2 < len(words):
                value = words[i+2]
            if value.startswith("-") or re.fullmatch(r"[;&|\n]+", value):
                continue
        elif word == "git" and words[i+1:i+2] == ["-C"] and i+2 < len(words):
            value = words[i+2]
        else:
            continue
        if len(value) > 4096:
            continue
        value = re.sub(r"\$(?:\{(\w+)\}|(\w+))",
                       lambda m: variables.get(m[1] or m[2], "$"), value)
        if assignment:
            variables[assignment[1]] = value if len(value) <= 4096 else "$"
        elif value and "$" not in value and "`" not in value and value != "-":
            path = os.path.join(cwd, os.path.expanduser(value))
            if word == "cd":
                cwd = variables["PWD"] = path
            paths.append((path, "cd" if word == "cd" else "git -C"))
    yield from reversed(paths)


def claude_targets(content, cwd, base, failed):
    for block in reversed(content):
        if block.get("type") != "tool_use":
            continue
        args = block.get("input") or {}
        name = block.get("name")
        if name == "Bash":
            yield from command_targets(args.get("command", ""), cwd)
        elif block.get("id") in failed:
            continue
        elif name in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
            path = args.get("file_path") or args.get("notebook_path")
            if path:
                yield os.path.join(cwd, path), "File edit"
        elif name == "ExitWorktree":
            yield base, "ExitWorktree"
    yield cwd, "Command directory"


def codex_targets(item, base):
    if item.get("status") != "completed":
        return
    if item.get("type") == "FileChange":
        for path in item["changes"]:
            yield os.path.join(base, path), "File edit"
    elif item.get("type") == "CommandExecution":
        cwd = item.get("cwd") or base
        if cwd.startswith("file://"):
            cwd = unquote(urlsplit(cwd).path)
        command = item.get("command") or []
        yield from command_targets(command[-1] if command else "", cwd)
        yield cwd, "Command directory"


def resolve(log, kind="codex", base=""):
    if kind == "codex":
        with open(log, "rb") as stream:
            base = json.loads(stream.readline())["payload"]["cwd"]
    if not base:
        return None
    data = subprocess.check_output(["git", "-C", base, "worktree", "list",
                                    "--porcelain", "-z"])
    roots = sorted((os.path.realpath(os.fsdecode(field[9:]))
                    for field in data.split(b"\0") if field.startswith(b"worktree ")),
                   key=len, reverse=True)
    if len(roots) < 2:
        return None

    @lru_cache(maxsize=128)
    def root(path):
        path = os.path.realpath(path)
        return next((r for r in roots if path == r or path.startswith(r + "/")), None)

    home = root(base)
    with open(log, "rb") as stream:
        stream.seek(max(0, os.fstat(stream.fileno()).st_size - 4000000))
        lines = stream.readlines()
    failed = set()
    saw_home = False
    for line in reversed(lines):
        if kind == "codex" and b'item_completed' not in line:
            continue
        if kind == "claude" and b'tool_use' not in line:
            continue
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if kind == "claude":
            if event.get("isSidechain") or event.get("type") not in ("assistant", "user"):
                continue
            blocks = event.get("message", {}).get("content")
            if not isinstance(blocks, list):
                continue
            content = [block for block in blocks if isinstance(block, dict)]
            # Tool results can carry the old cwd even after a successful move.
            if event["type"] == "user":
                failed.update(b["tool_use_id"] for b in content
                              if b.get("is_error") and b.get("tool_use_id"))
                continue
            # A return to the terminal cwd supersedes activity before the move.
            # A constant cwd is common even when every edit targets another tree.
            cwd = event.get("cwd")
            if cwd:
                location = root(cwd)
                if saw_home and location and location != home:
                    return None
                saw_home = location == home
            candidates = claude_targets(content, cwd or base, base, failed)
        else:
            payload = event.get("payload", {})
            if event.get("type") != "event_msg" or payload.get("type") != "item_completed":
                continue
            candidates = codex_targets(payload.get("item", {}), base)
        for path, source in candidates:
            tree = root(path)
            if tree and tree != home:
                return {"root": tree, "source": source, "path": path} if os.path.exists(os.path.join(tree, ".git")) else None
            # Root-level checks are common between worktree edits.
            if tree == home and (source == "File edit" or
                                 (kind == "claude" and source in ("cd", "ExitWorktree"))):
                return None
    return None


if __name__ == "__main__":
    print("wt-" + sys.argv[1], json.dumps(resolve(*sys.argv[2:])))
