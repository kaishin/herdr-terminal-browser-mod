#!/usr/bin/env python3
"""Install or update only the terminal-browser mod. Layouts, settings and keys are never written.

Refuses to touch a mods/terminal-browser folder that this checkout did not install, and never
follows or replaces a symlinked mod folder. On update, files removed from this checkout are
removed from the installed copy too. Herdr's generated jsconfig.json and .d.ts files are kept.

  python3 scripts/install.py            install or update
  python3 scripts/install.py --remove   remove the installed copy (only if this checkout made it)
"""
import os
import shutil
import sys
from pathlib import Path

NAME = "terminal-browser"
root = Path(__file__).resolve().parents[1]
home = Path(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")).expanduser()
source, target = root / "mods" / NAME, home / "mods" / NAME
marker = target / ".source"

if target.is_symlink():
    raise SystemExit(f"Refusing to change a symlinked mod folder: {target}")
if target.exists() and (not marker.is_file() or marker.read_text().strip() != str(source)):
    raise SystemExit(f"Refusing to overwrite a mod this checkout did not install: {target}\n"
                     "Remove or rename that folder yourself first.")


def runtime(path):
    return path.is_file() and not path.name.endswith(".d.ts") and path.name not in ("jsconfig.json", ".DS_Store")


if "--remove" in sys.argv[1:]:
    if target.exists():
        shutil.rmtree(target)
        print(f"removed {target}")
    else:
        print(f"not installed: {target}")
    raise SystemExit(0)

wanted = {path.relative_to(source) for path in source.rglob("*") if runtime(path)}
target.mkdir(parents=True, exist_ok=True)
for relative in sorted(wanted):
    dest = target / relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source / relative, dest)
for path in sorted(target.rglob("*"), reverse=True):
    relative = path.relative_to(target)
    if path.is_file() and runtime(path) and relative not in wanted and relative != Path(".source"):
        path.unlink()
    elif path.is_dir() and not any(path.iterdir()):
        path.rmdir()
marker.write_text(str(source) + "\n")
print(target)
