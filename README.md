# Herdr terminal-browser mod

Open a URL or a local dev page in a browser pane next to your agents in the Herdr
desktop app. The browser is [terminal-browser](https://terminal-browser.sh)
(Chromium, drawn with Kitty graphics). It runs in a real Herdr terminal pane. The
mod does not draw pages itself: Herdr mods have no web view.

![Dialog](docs/dialog.png)

![Browser pane](docs/browser-pane.png)

## What it does

- **Open in browser pane** dialog (command palette: "Open URL in browser pane").
  - Type a URL, `localhost:3000`, a bare port (`5173`), or a file path
    (`./index.html`, `~/site/a.html`). Enter opens it.
  - **Open:** Right, Below or New tab. The choice is remembered.
  - **Local servers:** dev servers that listen on this computer (`node`, `bun`,
    `deno`, `python`, `ruby`, `php`, `workerd` and similar; from
    `lsof -iTCP -sTCP:LISTEN`). Click one to open it.
  - **Recent:** the last 6 targets.
  - Errors show under the field: empty input, spaces, a scheme other than
    http/https/file, a bad port, terminal-browser not installed, or a space on
    another machine.
- The new pane runs `mods/terminal-browser/launch.sh <target>`. It:
  1. waits until Herdr shows the pane (see Limits), then
  2. removes terminal identity that herdr-core inherited from cmux/Ghostty, and
  3. runs `terminal-browser open <target>` in that pane (no split, no merge).
- Relative paths resolve from the focused pane's folder.

## Install

Needs Herdr desktop (tested: herdr-app 0.1.18, hc 0.1.22) and terminal-browser
(tested: v0.16.3 at `~/.local/bin/terminal-browser`).

```sh
python3 scripts/install.py           # copies mods/terminal-browser to ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/terminal-browser
python3 scripts/install.py --remove  # uninstall (only a copy this checkout installed)
```

The installer writes only `~/.config/herdr-app/mods/terminal-browser/` and a
`.source` marker in it. It refuses to replace a folder that this checkout did not
install, or a symlink. It does not change layouts, `keys.json` or `settings.json`.

To bind a key, add it to your own `keys.json` yourself, for example:

```json
{ "global": { "cmd-shift-b": { "command": "mod.open", "args": { "name": "terminal-browser" } } } }
```

## Use

1. Command palette (`⌘⇧P`) → **Open URL in browser pane**
   (or `herdr-app do mod.open --name terminal-browser`).
2. Type a target or click a local server. Press Enter.
3. Click the browser pane to type into the page. Use terminal-browser's own
   keys and toolbar. Close the pane to close the browser.

Agents can drive the page with `terminal-browser action -- snapshot` and similar,
but only with the cleaned environment (see "Upstream adapter gap").

## Develop and test

```sh
npm test        # node --test tests/*.test.mjs + sh tests/launch.test.sh
npm run check   # herdr-app check mods/terminal-browser
```

The tests do not start a browser or a terminal. `tests/launch.test.sh` runs
`launch.sh` with a fake terminal-browser (`TERMINAL_BROWSER_BIN`) and no TTY.
The view guards `exec` with `checking()`, so `herdr-app check` runs no programs.

## Capability findings

Tested on 2026-11-26 in the live window, in the mod author's own space. Details
and evidence: [docs/capabilities.md](docs/capabilities.md).

| Question | Result |
|---|---|
| Embedded web view in a mod | No. AGENTS.md: no HTML, CSS or web view. |
| Kitty graphics in a Herdr pane | Yes, once the window's view is attached: direct PNG, RGBA and Unicode placeholders draw. |
| Kitty graphics before the view attaches, or in a headless `hc run` terminal | No. The `a=q` query gets no reply and images are dropped. |
| terminal-browser in a pane | Yes. Pages render, update, and survive pane resize and zoom. |
| terminal-browser detects Herdr desktop | No. See below. |

## Limits

- **Startup wait.** Herdr's view must be attached before terminal-browser
  probes for graphics. `launch.sh` waits for a Kitty reply. A pane opened in a
  background tab shows "Waiting for Herdr to show this pane…" until you show it.
- **First frame size.** The first page frame can draw smaller than the pane
  (about 72% wide). Any real resize of the pane (drag a divider, zoom, split a
  neighbour) makes it fill the pane. Cause not confirmed; Herdr reports cells as
  9×18 px (`CSI 16t`) and 0 pixels in `TIOCGWINSZ`, while it draws images on a
  Retina display at a different scale. terminal-browser renders at 1× here, so
  pages are a little soft.
- **Pane title.** Split panes show `sh` in the header; `terminal.open` names
  only tabs.
- **This computer only.** A space on another machine is refused.
- **No link handler.** Cmd-click on a URL still opens your normal browser.
  Adding link rules makes Herdr add the mod to your layout's `link_handlers`;
  that is left to you.
- terminal-browser starts one shared daemon. Closing a pane ends its session,
  not the daemon.

## Upstream adapter gap (terminal-browser v0.16.3)

- The bundled adapters know the legacy Herdr TUI (`HERDR_PANE_ID`, `herdr pane
  split`, `~/.config/herdr/config.toml`). There is no adapter for Herdr desktop
  (`HC_TERMINAL_ID`, `herdr-app`/`hc`).
- herdr-core sets `TERM_PROGRAM=ghostty`, and here it also inherited
  `CMUX_*` and `GHOSTTY_*` from the cmux terminal that started it. Without
  cleanup, terminal-browser picks its **cmux** adapter (it would drive the cmux
  CLI) or its **Ghostty** adapter (AppleScript to Ghostty.app). Observed:
  `terminal-browser action` fails with "Ghostty is not running, so there is no
  window to script". `launch.sh` removes those variables before it runs
  terminal-browser. It does not set any `HERDR_*` variable.
- The Kitty graphics probe has a 500 ms timeout and runs once at start.
- terminal-browser has a supported extension point,
  `TERMINAL_BROWSER_TERMINAL_SOCKET` (JSON lines: `hello`, `getCurrentPane`,
  `split`, `listPanes`, `neighbor`, `sendText`, `pasteKey`, `focusPane`). A small
  helper that answers it with `herdr-app do pane.split` / `hc` would give agents
  `terminal-browser open --split` and `new-tab` inside Herdr desktop. Not built
  here: a mod cannot listen on a socket, so it needs a separate helper process.

## Files

```
mods/terminal-browser/main.js     the dialog
mods/terminal-browser/model.js    pure helpers (URL rules, lsof parsing, recents)
mods/terminal-browser/launch.sh   waits for the view, cleans env, runs terminal-browser
mods/terminal-browser/mod.json    dialog overlay and palette entry
scripts/install.py                install / update / remove
tests/                            node and shell tests
docs/                             findings and screenshots
```

## License

[MIT](LICENSE).
