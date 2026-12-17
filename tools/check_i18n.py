#!/usr/bin/env python3
"""The languages stay one set (`q_languages`, `in_3036`): a read of the files, nothing is run.

  python3 tools/check_i18n.py

Errors (exit 1): a text of `app/src/locales/en.ts` that is no longer in the code as written (the English was changed, so every translation of it is out of date: change it in `en.ts`
and in each language); a language with a text missing, or one the English does not have; a translation with other `{0}` pieces than its English; a translation that is empty.
A text of the Settings page's short kinds (a section title, a row's name, an option, a button) that is in the code and not in `en.ts` is also an error: it is not translated yet.
"""
import re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "app" / "src"
LOC = SRC / "locales"
Q = r'"((?:[^"\\\n]|\\.)+)"'
def strings(path):
    out = []
    for m in re.finditer(r'(?:^|\n)\s*(?:"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'),?', path.read_text()):
        out.append(m.group(1) if m.group(1) is not None else m.group(2))
    return out
def table(path):
    return {m.group(1): m.group(2) for m in re.finditer(r'^\s*"((?:[^"\\\n]|\\.)*)":\s*"((?:[^"\\\n]|\\.)*)",?\s*$', path.read_text(), re.M)}
def un(s): return s.encode().decode("unicode_escape").encode("latin1").decode("utf-8") if "\\" in s else s
errors = []
en = [un(s) for s in strings(LOC / "en.ts")]
code = "\n".join(p.read_text() for p in SRC.rglob("*.ts") if "locales" not in p.parts)
for s in en:
    if ('"' + s + '"') not in code and ('"' + s.replace('"', '\\"') + '"') not in code:
        errors.append(f"en.ts: «{s}» is not in the code as written: the English changed? change it in every language too")
settings = (SRC / "ui" / "settings.ts").read_text()
for pat in (r'choice\(' + Q, r'section\(' + Q, r'\bt: ' + Q, r'textButton\(' + Q):
    for m in re.finditer(pat, settings):
        if m.group(1) not in en and not m.group(1).startswith("$"):
            errors.append(f"settings.ts: «{m.group(1)}» is not translated yet (add it to locales/en.ts and each language)")
for f in sorted(LOC.glob("*.ts")):
    if f.name == "en.ts": continue
    t = table(f)
    for s in en:
        if s not in t: errors.append(f"{f.name}: missing «{s}»")
        elif not t[s].strip(): errors.append(f"{f.name}: empty translation of «{s}»")
        elif sorted(re.findall(r"\{\d+\}", s)) != sorted(re.findall(r"\{\d+\}", t[s])): errors.append(f"{f.name}: «{s}» and its translation have different {{n}} pieces")
    for k in t:
        if k not in en: errors.append(f"{f.name}: «{k}» is not in en.ts")
for e in errors: print("ERROR:", e)
if errors: sys.exit(1)
print(f"OK: {len(en)} texts in {len(list(LOC.glob('*.ts'))) - 1} languages")
