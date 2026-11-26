# Capability tests

Date: 2026-11-26. herdr-app 0.1.18, hc 0.1.22, terminal-browser v0.16.3, macOS,
Retina display (window frame 3840×2098 px). All tests ran in the author's own
space and tab; test panes were split from the author's pane and closed after.

## 1. Can a mod embed a web view?

No. `~/.config/herdr-app/AGENTS.md`: "You can't: use HTML, CSS, a web view, Node
APIs or `setTimeout`". `herdr.d.ts` has no web view element. A mod can show a
terminal in a block or open a terminal pane, so the browser must run in a
terminal.

## 2. Does a Herdr terminal answer the Kitty graphics query?

terminal-browser sends `ESC _Gi=4207,a=q,t=d,f=24,s=1,v=1;AAAA ESC \` then
`ESC [c`, and needs `Gi=4207;OK` before DA1 (500 ms timeout).

| Where | Reply |
|---|---|
| Headless `hc run` terminal (no pane) | `ESC[?62;22c ESC[4;2400;2000t ESC[6;20;10t` (no `G` reply) |
| New pane, probe at once | `ESC[?62;22c ESC[4;1794;1560t ESC[6;26;12t` (no `G` reply) |
| New pane, probe after 3 s | `ESC[4;720;1080t ESC[6;18;9t ESC_Gi=4207;OK ESC\ ESC[?62;22c ESC_Gi=4207;OK ESC\` |

The window's view answers graphics queries. Until it attaches, the core answers
only DA1 and size reports, so terminal-browser would say "unsupported".
`launch.sh` waits for an `OK` before it starts terminal-browser.

## 3. Does Herdr draw Kitty images?

- Sent at once in a new pane: RGB direct (`t=d`), RGB temp file (`t=t`), PNG,
  RGBA and Unicode placeholders all drew nothing.
- Sent after 3 s: PNG (`f=100`), RGBA (`f=32`) and a Unicode placeholder image
  (`U=1`) all drew. See [kitty-test.png](kitty-test.png).

## 4. Does terminal-browser render in a pane?

Yes, with `launch.sh`: a local file and `localhost:47123` (a throwaway
`python3 -m http.server` started for the test) rendered. A click through
`terminal-browser action -- click button` changed the page and the pane showed
the change. The pane redrew after a neighbour split closed (1–3 s) and after the
pane was hidden by zooming another pane and shown again (under 1 s).

The first frame drew at about 72% of the pane width
([first-frame.png](first-frame.png)). The browser reported viewport 1170×1242 =
130×69 cells at the 9×18 px that Herdr reports (`CSI 16t`). `TIOCGWINSZ` reports
0 pixels. Same-size SIGWINCH did not fix it; a real resize did
([browser-pane.png](browser-pane.png)).

## 5. terminal-browser's terminal detection inside Herdr desktop

Order of adapters in v0.16.3: herdr (legacy TUI, needs `HERDR_PANE_ID`), tmux,
tty7, rex, wezterm, kitty, cmux, supacode, iterm2, ghostty, vscode. The bundle
has no `HC_TERMINAL_ID` or `herdr-app` reference.

herdr-core terminals here carry `TERM_PROGRAM=ghostty` (core identity) and, from
the cmux terminal that started the core, `CMUX_SURFACE_ID`, `CMUX_*`,
`GHOSTTY_RESOURCES_DIR`, `GHOSTTY_SURFACE_ID`. So terminal-browser selects the
cmux adapter (drives the cmux CLI) or, without `CMUX_SURFACE_ID`, the Ghostty
adapter (AppleScript to Ghostty.app). Observed with only `CMUX_SURFACE_ID` and
`TERM_PROGRAM` removed:

```
$ terminal-browser action --browser 30485-1 -- snapshot
terminal-browser: Ghostty is not running, so there is no window to script
```

With all of them removed, `action -- snapshot` and `action -- click` worked.
`open` with no `--split` in an interactive TTY does not split, list or focus
panes (`openCommand` → `openHere`), so the pane path works once graphics are
detected.

## 6. Extension point

`TERMINAL_BROWSER_TERMINAL_SOCKET` names a Unix socket. terminal-browser sends
one JSON line per call (`{id, method, params, caller}`) and reads one JSON line
back. Methods: `hello` (returns `{name, methods}`), `getCurrentPane`, `split`,
`listPanes`, `neighbor`, `sendText`, `pasteKey`, `focusPane`. This is the
supported way to add Herdr desktop splits for agents. It needs a helper
process; a mod cannot listen on a socket.
