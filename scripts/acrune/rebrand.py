#!/usr/bin/env python3
"""One-shot rebrand of the T3 Code source tree to Acrune Code.

The MIT license covers T3 Code's source, not its names or logos (TRADEMARK.md),
so a distributed fork must carry its own branding. This script swaps the
user-visible product names and the app identifiers that would otherwise make
this build share state with an installed copy of T3 Code. It is idempotent.
"""
import os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SKIP_DIRS = {"node_modules", ".git", "third-party-licenses", "infra", "native", "dist", "dist-electron", ".turbo", "build", "out"}
SKIP_FILES = {"LICENSE", "TRADEMARK.md", "pnpm-lock.yaml", "rebrand.py"}
EXTS = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".md", ".mdx", ".html", ".css", ".yml", ".yaml", ".plist", ".xml", ".txt", ".desktop", ".sh", ".toml", ""}

# Ordered: longer, more specific patterns first.
RULES = [
    ("com.t3tools.t3code", "com.acrune.code"),
    ("com.t3tools.T3Code", "com.acrune.AcruneCode"),
    ("T3 Connect", "Cloud Connect"),
    ("T3 Code", "Acrune Code"),
]

changed = 0
for dirpath, dirnames, filenames in os.walk(ROOT):
    dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
    for name in filenames:
        if name in SKIP_FILES:
            continue
        ext = os.path.splitext(name)[1]
        if ext not in EXTS:
            continue
        path = os.path.join(dirpath, name)
        try:
            with open(path, "r", encoding="utf-8") as fh:
                text = fh.read()
        except (UnicodeDecodeError, OSError):
            continue
        new = text
        for old, rep in RULES:
            new = new.replace(old, rep)
        if new != text:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(new)
            changed += 1
print(f"rebranded {changed} files")
