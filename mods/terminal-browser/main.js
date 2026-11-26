// Open a URL or a local dev page with terminal-browser in a real Herdr terminal pane.
// The browser itself is terminal-browser (Chromium drawn with Kitty graphics); this
// dialog only chooses what to open and where, then starts launch.sh in a new pane.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { run, props, closeOverlay, theme, exec, checking, focused, spaces, appHome, home } from "herdr";
import { PLACES, normalizeTarget, titleFor, remember, parseListeners, launchArgv } from "./model.js";

const MOD = "terminal-browser";
const RECENT_KEY = "recent";
const PLACE_KEY = "place";

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Remembering is a convenience; opening still works without it.
  }
}

export default class TerminalBrowser extends View {
  init(_props, cx) {
    this.text = "";
    this.error = null;
    this.recent = load(RECENT_KEY, []);
    const place = load(PLACE_KEY, "right");
    this.place = PLACES.some((p) => p.id === place) ? place : "right";
    this.servers = null; // null: still looking
    this.installed = null; // null: still checking
    this.input = InputState.new({ placeholder: "localhost:3000, https://example.com, ./index.html" });
    this.input.on("change", (_e, cx) => {
      this.text = this.input.value();
      if (this.error) this.error = null;
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.open(this.text, cx));
    this.inputFocused = true;
    this.input.on("focus", (_e, cx) => { this.inputFocused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.inputFocused = false; cx.notify(); });
    this.input.focus();
    this.handle = cx.focus_handle();
    if (checking()) {
      this.installed = true;
      this.servers = [];
      return;
    }
    // The dialog can open before the window hands it the keyboard; ask again.
    cx.timer.after(600, () => this.input.focus());
    cx.spawn(async (cx) => {
      const found = await exec("/bin/sh", ["-c",
        'command -v terminal-browser || { test -x "$HOME/.local/bin/terminal-browser" && echo "$HOME/.local/bin/terminal-browser"; }'],
      { timeout: 5000 }).catch(() => null);
      this.installed = Boolean(found && found.code === 0 && found.stdout.trim());
      cx.notify();
    });
    cx.spawn(async (cx) => {
      const listed = await exec("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"], { timeout: 5000 }).catch(() => null);
      this.servers = listed ? parseListeners(listed.stdout) : [];
      cx.notify();
    });
  }

  /** Where the new pane goes, or an error the person can act on. */
  where() {
    const now = focused();
    const space = spaces().find((s) => s.id === now?.space);
    if (space?.machine) {
      return { error: `This space is on ${space.machine}. Browser panes run on this computer; switch to a local space.` };
    }
    // terminal.open right/down splits the focused pane; without one, use a tab.
    const place = this.place !== "tab" && !now?.pane ? "tab" : this.place;
    return { place, folder: now?.cwd ?? null };
  }

  open(input, cx) {
    if (this.installed === false) {
      this.error = "terminal-browser is not installed. Install it from https://terminal-browser.sh.";
      cx?.notify();
      return;
    }
    const normalized = normalizeTarget(input, { home: home() });
    if (normalized.error) {
      this.error = normalized.error;
      cx?.notify();
      return;
    }
    const where = this.where();
    if (where.error) {
      this.error = where.error;
      cx?.notify();
      return;
    }
    const target = normalized.target;
    const launcher = `${appHome()}/mods/${MOD}/launch.sh`;
    const args = { argv: launchArgv(launcher, target), place: where.place, name: titleFor(target) };
    if (where.folder) args.folder = where.folder;
    this.recent = remember(this.recent, target);
    save(RECENT_KEY, this.recent);
    save(PLACE_KEY, this.place);
    closeOverlay(props().overlay);
    run("terminal.open", args);
  }

  key(e, cx) {
    if (e.key === "escape") {
      closeOverlay(props().overlay);
      cx.stop_propagation();
    }
  }

  render() {
    const t = theme();
    const label = (text) => div().pt(16).pb(7).text_size(11.5).text_color(t.dim).child(text);
    const button = (id, text, primary, action) => h_flex().id(id).h(32).px(14).items_center().rounded(8)
      .border_1().border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground).text_size(12.5).font_medium().cursor_pointer()
      .hover((s) => s.opacity(0.88)).on_click((_e, cx) => action(cx)).child(text);
    const row = (id, main, detail, action) => h_flex().id(id).h(28).px(8).gap(10).items_center().rounded(6)
      .cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => action(cx))
      .child(div().flex_1().truncate().text_size(12.5).text_color(t.foreground).child(main))
      .when(Boolean(detail), (el) => el.child(div().text_size(11.5).text_color(t.dim).child(detail)));

    const places = h_flex().gap(2).p(2).rounded(8).bg(t.background).border_1().border_color(t.input).children(
      PLACES.map((p) => h_flex().id(`place-${p.id}`).h(26).px(12).items_center().rounded(6).cursor_pointer()
        .text_size(12).font_medium()
        .bg(this.place === p.id ? t.selected : t.background)
        .text_color(this.place === p.id ? t.foreground : t.muted)
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.place = p.id; save(PLACE_KEY, p.id); cx.notify(); })
        .child(p.label)));

    let servers;
    if (this.servers === null) servers = div().px(8).text_size(12).text_color(t.dim).child("Looking for local servers…");
    else if (this.servers.length === 0) servers = div().px(8).text_size(12).text_color(t.dim).child("No dev servers listening. Type a port to open one.");
    else servers = v_flex().children(this.servers.map((s) =>
      row(`server-${s.port}`, s.url, s.command, (cx) => this.open(s.url, cx))));

    const recent = this.recent.length === 0 ? null : v_flex().children(this.recent.map((r, i) =>
      row(`recent-${i}`, r, null, (cx) => this.open(r, cx))));

    const missing = this.installed === false;
    const error = missing
      ? "terminal-browser is not installed. Install it from https://terminal-browser.sh, then try again."
      : this.error;

    return v_flex().id("terminal-browser").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .w_full().min_h(0).p(18).bg(t.popover).text_color(t.foreground)
      .child(h_flex().items_center()
        .child(div().flex_1().text_size(15).font_semibold().child("Open in browser pane"))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(div().pt(4).text_size(11.5).text_color(t.dim)
        .child("Runs terminal-browser in a terminal pane, next to your agents."))
      .child(label("URL, port or file"))
      .child(Input.new(this.input).h(36).px(10).rounded(9).border_1()
        .border_color(error ? t.blocked : this.inputFocused ? t.accent : t.input)
        .bg(t.background).text_size(12.8).text_color(t.foreground))
      .when(Boolean(error), (el) => el.child(div().pt(6).text_size(11.5).text_color(t.blocked).child(error)))
      .child(label("Open"))
      .child(h_flex().child(places))
      .child(label("Local servers"))
      .child(servers)
      .when(Boolean(recent), (el) => el.child(label("Recent")).child(recent))
      .child(h_flex().pt(20).gap(8).justify_end()
        .child(button("tb-cancel", "Cancel", false, () => closeOverlay(props().overlay)))
        .child(button("tb-open", "Open", true, (cx) => this.open(this.text, cx))));
  }
}
