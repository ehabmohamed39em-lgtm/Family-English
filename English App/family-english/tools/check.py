#!/usr/bin/env python3
"""Quick consistency check. Run from the project folder:  python3 tools/check.py

- sw.js VERSION matches js/config.js APP_VERSION
- every file in the sw.js SHELL list exists
- every .js / .css / icon file in the project is in the SHELL list (so it works offline)
- English and Arabic UI strings have the same keys
"""
import json, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
errors = []

sw = (root / "sw.js").read_text(encoding="utf-8")
cfg = (root / "js/config.js").read_text(encoding="utf-8")
sw_ver = re.search(r"const VERSION = '([^']+)'", sw).group(1)
app_ver = re.search(r"APP_VERSION = '([^']+)'", cfg).group(1)
if sw_ver != app_ver:
    errors.append(f"Version mismatch: sw.js {sw_ver} vs js/config.js {app_ver}")

shell_block = re.search(r"const SHELL = \[(.*?)\];", sw, re.S).group(1)
shell = re.findall(r"'([^']+)'", shell_block)
for p in shell:
    if p == "./":
        continue
    if not (root / p).is_file():
        errors.append(f"SHELL lists a missing file: {p}")

for f in list(root.glob("js/**/*.js")) + list(root.glob("css/*.css")) + list(root.glob("icons/*.png")) + list(root.glob("content/**/*.json")):
    rel = f.relative_to(root).as_posix()
    # Dictionary parts after the first are downloaded on demand (and kept offline once used).
    if rel.startswith("content/dict/shard-") and not rel.startswith("content/dict/shard-001-"):
        continue
    if rel not in shell:
        errors.append(f"Not cached for offline (add to SHELL in sw.js): {rel}")

i18n = (root / "js/i18n.js").read_text(encoding="utf-8")
en_block = re.search(r"\ben: \{(.*?)\n  \},", i18n, re.S).group(1)
ar_block = re.search(r"\bar: \{(.*?)\n  \},", i18n, re.S).group(1)
key_re = re.compile(r"^\s*'([\w.]+)':", re.M)
en_keys, ar_keys = set(key_re.findall(en_block)), set(key_re.findall(ar_block))
for k in sorted(en_keys - ar_keys):
    errors.append(f"Arabic string missing: {k}")
for k in sorted(ar_keys - en_keys):
    errors.append(f"English string missing: {k}")

json.loads((root / "manifest.webmanifest").read_text(encoding="utf-8"))
for f in root.glob("content/**/*.json"):
    try:
        json.loads(f.read_text(encoding="utf-8"))
    except Exception as e:
        errors.append(f"Invalid JSON in {f.relative_to(root)}: {e}")

idx = json.loads((root / "content/dict/index.json").read_text(encoding="utf-8"))
for sh in idx["shards"]:
    if not (root / "content/dict" / sh["file"]).is_file():
        errors.append(f"Dictionary index lists a missing part: {sh['file']}")
for f in root.glob("content/dict/shard-*.json"):
    if f.name not in {sh["file"] for sh in idx["shards"]}:
        errors.append(f"Old dictionary part not in the index (delete it): {f.name}")

if errors:
    print("PROBLEMS FOUND:")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print(f"OK: version {sw_ver}, {len(shell)} shell files, {len(en_keys)} UI strings in both languages.")
