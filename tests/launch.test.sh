#!/bin/sh
# Tests launch.sh without Herdr or a TTY: a fake terminal-browser records its
# arguments and environment. Nothing here touches a real browser or terminal.
set -u
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
launch=$root/mods/terminal-browser/launch.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail=0
check() { if eval "$2"; then echo "ok - $1"; else echo "not ok - $1"; fail=1; fi; }

cat >"$tmp/fake-tb" <<'FAKE'
#!/bin/sh
printf '%s\n' "$@" >"$OUT.args"
env >"$OUT.env"
exit 0
FAKE
chmod +x "$tmp/fake-tb"

OUT=$tmp/run1 TERMINAL_BROWSER_BIN=$tmp/fake-tb \
  CMUX_SURFACE_ID=abc CMUX_WORKSPACE_ID=def GHOSTTY_RESOURCES_DIR=/x GHOSTTY_SURFACE_ID=1 \
  TERM_PROGRAM=ghostty TERM_PROGRAM_VERSION=1 HC_TERMINAL_ID=t1 \
  sh "$launch" localhost:3000 </dev/null >"$tmp/run1.out" 2>&1
code=$?
check "exits 0 when terminal-browser does" '[ "$code" -eq 0 ]'
check "runs open with the url" '[ "$(cat "$tmp/run1.args")" = "$(printf "open\nlocalhost:3000")" ]'
check "removes CMUX_* variables" '! grep -q "^CMUX_" "$tmp/run1.env"'
check "removes Ghostty identity" '! grep -q "^GHOSTTY_" "$tmp/run1.env" && ! grep -q "^TERM_PROGRAM" "$tmp/run1.env"'
check "keeps herdr-core identity" 'grep -q "^HC_TERMINAL_ID=t1$" "$tmp/run1.env"'
check "disables merging into other browsers" 'grep -q "^TERMINAL_BROWSER_NO_MERGE=1$" "$tmp/run1.env"'

OUT=$tmp/run2 TERMINAL_BROWSER_BIN=$tmp/fake-tb sh "$launch" </dev/null >/dev/null 2>&1
check "runs open without a url" '[ "$(cat "$tmp/run2.args")" = "open" ]'

printf '#!/bin/sh\necho boom >&2\nexit 3\n' >"$tmp/failing-tb"; chmod +x "$tmp/failing-tb"
TERMINAL_BROWSER_BIN=$tmp/failing-tb sh "$launch" x </dev/null >"$tmp/run3.out" 2>&1
code=$?
check "passes on a failure exit code" '[ "$code" -eq 3 ]'
check "explains a failure" 'grep -q "exited with code 3" "$tmp/run3.out"'

PATH=/usr/bin:/bin HOME=$tmp/nohome sh "$launch" x </dev/null >"$tmp/run4.out" 2>&1
code=$?
check "reports a missing terminal-browser" '[ "$code" -eq 127 ] && grep -q "not installed" "$tmp/run4.out"'

exit $fail
