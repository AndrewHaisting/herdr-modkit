"""Resolve local Codex activity from the sidebar's matched session log."""
import json
import os
import shlex
import subprocess
import sys
from urllib.parse import unquote, urlsplit


def targets(item, base):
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
        try:
            lexer = shlex.shlex(command[-1] if command else "", posix=True,
                                punctuation_chars=";&|")
            lexer.whitespace_split = True
            words = list(lexer)
        except ValueError:
            words = []
        source = "Command directory"
        paths = []
        for i, word in enumerate(words[:-1]):
            if i and words[i-1] not in (";", "&&", "||", "|"):
                continue
            if word == "cd":
                source = "cd"
                cwd = os.path.join(cwd, os.path.expanduser(words[i+1]))
            elif word == "git" and words[i+1] == "-C" and i+2 < len(words):
                paths.append(os.path.join(cwd, os.path.expanduser(words[i+2])))
        for path in reversed(paths):
            yield path, "git -C"
        yield cwd, source


def resolve(log):
    with open(log, "rb") as stream:
        base = json.loads(stream.readline())["payload"]["cwd"]
        stream.seek(max(stream.tell(), os.fstat(stream.fileno()).st_size - 4000000))
        lines = stream.readlines()
    data = subprocess.check_output(["git", "-C", base, "worktree", "list",
                                    "--porcelain", "-z"])
    roots = sorted((os.path.realpath(os.fsdecode(field[9:]))
                    for field in data.split(b"\0") if field.startswith(b"worktree ")),
                   key=len, reverse=True)
    if len(roots) < 2:
        return None

    def root(path):
        path = os.path.realpath(path)
        return next((r for r in roots if path == r or path.startswith(r + "/")), None)

    home = root(base)
    for line in reversed(lines):
        if b'item_completed' not in line:
            continue
        try:
            event = json.loads(line)
        except ValueError:
            continue
        payload = event.get("payload", {})
        if event.get("type") != "event_msg" or payload.get("type") != "item_completed":
            continue
        for path, source in targets(payload.get("item", {}), base):
            tree = root(path)
            if tree and tree != home:
                return {"root": tree, "source": source, "path": path} if os.path.isfile(os.path.join(tree, ".git")) else None
            # Root-level checks are common between worktree edits.
            if source == "File edit" and tree == home:
                return None
    return None


if __name__ == "__main__":
    print("wt-" + sys.argv[1], json.dumps(resolve(sys.argv[2])))
