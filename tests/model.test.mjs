import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTarget, titleFor, remember, parseListeners, launchArgv } from "../mods/terminal-browser/model.js";

test("normalizeTarget keeps URLs, hosts and paths for terminal-browser", () => {
  assert.deepEqual(normalizeTarget(" https://example.com/a "), { target: "https://example.com/a" });
  assert.deepEqual(normalizeTarget("localhost:5173"), { target: "localhost:5173" });
  assert.deepEqual(normalizeTarget("./index.html"), { target: "./index.html" });
  assert.deepEqual(normalizeTarget("file:///tmp/a.html"), { target: "file:///tmp/a.html" });
});

test("normalizeTarget turns a bare port into localhost", () => {
  assert.deepEqual(normalizeTarget("3000"), { target: "localhost:3000" });
  assert.ok(normalizeTarget("70000").error);
});

test("normalizeTarget expands ~ with the home folder", () => {
  assert.deepEqual(normalizeTarget("~/site/a.html", { home: "/Users/me" }), { target: "/Users/me/site/a.html" });
  assert.ok(normalizeTarget("~/a", {}).error);
});

test("normalizeTarget rejects empty input, spaces and other schemes", () => {
  assert.ok(normalizeTarget("").error);
  assert.ok(normalizeTarget("   ").error);
  assert.ok(normalizeTarget("a b").error);
  assert.match(normalizeTarget("ftp://x").error, /ftp/);
});

test("titleFor names the pane after the host or file", () => {
  assert.equal(titleFor("https://github.com/x"), "Browser · github.com");
  assert.equal(titleFor("localhost:3000/a"), "Browser · localhost:3000");
  assert.equal(titleFor("/tmp/site/report.html"), "Browser · report.html");
  assert.equal(titleFor("file:///tmp/a.html"), "Browser · a.html");
});

test("remember moves a target to the front without duplicates", () => {
  assert.deepEqual(remember(["b", "a"], "a"), ["a", "b"]);
  assert.deepEqual(remember(["1", "2", "3"], "4", 3), ["4", "1", "2"]);
  assert.deepEqual(remember(null, "x"), ["x"]);
});

test("parseListeners keeps local dev servers only", () => {
  const lsof = [
    "p1", "cnode", "n[::1]:4321", "n127.0.0.1:4321",
    "p2", "cControlCenter", "n*:5000",
    "p3", "cpython3.12", "n*:8000",
    "p4", "cnode", "n127.0.0.1:9229",
    "p5", "cnode", "n127.0.0.1:52887",
    "p6", "cOrbStack Helper", "n127.0.0.1:5432",
    "p7", "cnode", "n192.168.1.4:3000",
    "p8", "cbun", "n*:80",
  ].join("\n");
  assert.deepEqual(parseListeners(lsof), [
    { port: 4321, command: "node", url: "localhost:4321" },
    { port: 8000, command: "python3.12", url: "localhost:8000" },
  ]);
});

test("parseListeners limits the list", () => {
  const lsof = Array.from({ length: 12 }, (_, i) => `p${i}\ncnode\nn*:${3000 + i}`).join("\n");
  assert.equal(parseListeners(lsof, 8).length, 8);
});

test("launchArgv runs the launcher with sh", () => {
  assert.deepEqual(launchArgv("/h/mods/terminal-browser/launch.sh", "localhost:1"), ["/bin/sh", "/h/mods/terminal-browser/launch.sh", "localhost:1"]);
});
