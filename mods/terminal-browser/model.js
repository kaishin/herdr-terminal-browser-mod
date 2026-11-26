// Pure helpers for the terminal-browser mod. No Herdr imports, so tests run in Node.

export const PLACES = [
  { id: "right", label: "Right" },
  { id: "down", label: "Below" },
  { id: "tab", label: "New tab" },
];

export const RECENT_LIMIT = 6;

/** Turns what the person typed into the argument for `terminal-browser open`.
 *  terminal-browser itself accepts URLs, bare hosts, `localhost:3000`, a port and
 *  file paths; this only trims, expands `~` and rejects what can't work.
 *  Returns { target } or { error }. */
export function normalizeTarget(input, { home } = {}) {
  const text = String(input ?? "").trim();
  if (!text) return { error: "Enter a URL, a port or a file path." };
  if (/\s/.test(text)) return { error: "A URL can't contain spaces." };
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const scheme = text.slice(0, text.indexOf(":")).toLowerCase();
    if (!["http", "https", "file"].includes(scheme)) {
      return { error: `terminal-browser opens http, https and file URLs, not ${scheme}.` };
    }
    return { target: text };
  }
  if (/^\d{1,5}$/.test(text)) {
    const port = Number(text);
    if (port < 1 || port > 65535) return { error: `${text} is not a valid port.` };
    return { target: `localhost:${port}` };
  }
  if (text === "~" || text.startsWith("~/")) {
    if (!home) return { error: "Can't expand ~ without a home folder." };
    return { target: home + text.slice(1) };
  }
  return { target: text };
}

/** A short pane/tab name for a target: its host, or the file name. */
export function titleFor(target) {
  const text = String(target);
  const url = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(text);
  if (url) {
    if (/^file:/i.test(text)) return "Browser · " + baseName(text.replace(/^file:\/\//i, ""));
    return "Browser · " + (url[1] || text);
  }
  if (text.startsWith("/") || text.startsWith(".") || text.startsWith("~")) return "Browser · " + baseName(text);
  return "Browser · " + text.split(/[/?#]/)[0];
}

function baseName(path) {
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

/** Adds a target to the front of a recent list, without duplicates. */
export function remember(list, target, limit = RECENT_LIMIT) {
  const rest = (Array.isArray(list) ? list : []).filter((item) => typeof item === "string" && item !== target);
  return [target, ...rest].slice(0, limit);
}

// Programs that usually serve a dev page. Anything else (databases, desktop apps, system
// services) is left out of the list; the person can still type its port.
const DEV_SERVER = /^(node|bun|deno|python[\d.]*|ruby|php|java|workerd|wrangler|vite|esbuild|astro|next-server|nuxt|hugo|jekyll|puma|rails|bundle|uvicorn|gunicorn|flask|dotnet|beam\.smp|caddy|http-server|serve|air|go)$/i;
// Debugger ports dev runtimes also open.
const DEBUG_PORTS = new Set([9222, 9229]);
const LOCAL_HOSTS = new Set(["*", "127.0.0.1", "[::1]", "[::]", "localhost", "0.0.0.0"]);
export const LISTENER_LIMIT = 8;

/** Parses `lsof -nP -iTCP -sTCP:LISTEN -Fpcn` into local dev servers:
 *  [{ port, command, url }], sorted by port, one per port, at most `limit`. Keeps known
 *  dev runtimes on local or wildcard addresses; skips privileged, ephemeral and debugger ports. */
export function parseListeners(output, limit = LISTENER_LIMIT) {
  const found = new Map();
  let command = "";
  for (const line of String(output ?? "").split("\n")) {
    if (line.startsWith("p")) command = "";
    else if (line.startsWith("c")) command = line.slice(1).trim();
    else if (line.startsWith("n")) {
      const match = /^(.*):(\d+)$/.exec(line.slice(1));
      if (!match || !DEV_SERVER.test(command) || !LOCAL_HOSTS.has(match[1])) continue;
      const port = Number(match[2]);
      if (port < 1024 || port >= 49152 || DEBUG_PORTS.has(port)) continue;
      if (!found.has(port)) found.set(port, { port, command, url: `localhost:${port}` });
    }
  }
  return [...found.values()].sort((a, b) => a.port - b.port).slice(0, limit);
}

/** The argv for the pane: the launcher script and the target. */
export function launchArgv(launcher, target) {
  return ["/bin/sh", launcher, target];
}
