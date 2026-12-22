// node.js: runs Node from a mod, even when only an interactive shell knows where it is.
// Herdr has the login shell's PATH; nvm, fnm and manual installs often add Node in ~/.zshrc instead.
// agent-usage-gui and quota-lab each carry a copy of this file; keep the two identical.

export const NODE_MISSING = "Node.js not found. Install Node 18+ or add it to your login shell's PATH, then restart Herdr.";
const PROBE_TIMEOUT_MS = 2_000;
const LOOKUP_TIMEOUT_MS = 8_000;
// Ask Node for its own path: `command -v` can name a shell function or alias. The marker separates
// the answer from anything the shell's startup files print.
const MARK = "herdr-node:";
const LOOKUP = `exec "\${SHELL:-/bin/zsh}" -lic "node -p '\\"${MARK}\\" + process.execPath'" </dev/null`;

export function nodeRunner(exec) {
  let node = "node";

  const works = async (command) => {
    try {
      return (await exec(command, ["--version"], { timeout: PROBE_TIMEOUT_MS })).code === 0;
    } catch {
      return false;
    }
  };

  const lookup = async () => {
    try {
      const r = await exec("sh", ["-c", LOOKUP], { timeout: LOOKUP_TIMEOUT_MS });
      const line = r.stdout.split("\n").find((l) => l.includes(MARK));
      return line ? line.slice(line.indexOf(MARK) + MARK.length).trim() : null;
    } catch {
      return null;
    }
  };

  return async (args, options) => {
    const command = node;
    try {
      return await exec(command, args, options);
    } catch (error) {
      // exec also rejects for reasons unrelated to finding Node, such as a timeout.
      if (await works(command)) throw error;
    }
    const found = await lookup();
    if (!found) {
      node = "node";
      throw new Error(NODE_MISSING);
    }
    node = found;
    return exec(found, args, options);
  };
}
