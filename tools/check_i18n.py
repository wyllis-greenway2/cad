#!/usr/bin/env python3
"""The languages stay one set (`q_languages`, `in_3036`): a read of the files, nothing is run.

  python3 tools/check_i18n.py

Errors (exit 1): a text of `app/src/locales/en.ts` that is no longer in the code as written (the English was changed, so every translation of it is out of date: change it in `en.ts`
and in each language); a language with a text missing, or one the English does not have; a translation with other `{0}` pieces than its English; a translation that is empty.
A text shown to people (a `label:`, `title:`, `hint:`, `message:`, `say:`, `why:`, `note:`, `text:` or `reason:` string, `textContent =`, `notify(`, `flash(`, `refuse(`) that is neither in `locales/en.ts` nor `t("...")`-wrapped nor in
`tools/i18n_baseline.json` (the texts that were not translated yet when the check was made: it only ever shrinks) is an error: register it (`en.ts` and each language) or mark the line `// i18n:ok <reason>` (a unit, a name, a formula).
  --list     every display text not yet registered
  --update   rewrite the baseline: it only ever loses entries
A text of the Settings page's short kinds (a section title, a row's name, an option, a button) that is in the code and not in `en.ts` is also an error: it is not translated yet.
"""
import hashlib, json, re, sys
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
    return {un(m.group(1)): m.group(2) for m in re.finditer(r'^\s*"((?:[^"\\\n]|\\.)*)":\s*"((?:[^"\\\n]|\\.)*)",?\s*$', path.read_text(), re.M)}
def un(s): return s.encode().decode("unicode_escape").encode("latin1").decode("utf-8") if "\\" in s else s
errors = []
en = [un(s) for s in strings(LOC / "en.ts")]
code = "\n".join(p.read_text() for p in SRC.rglob("*.ts") if "locales" not in p.parts)
maybe_gone = [s for s in en if ('"' + s + '"') not in code and ('"' + s.replace('"', '\\"') + '"') not in code]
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
for p in SRC.rglob("*.ts"):
    if "locales" in p.parts or p.name == "i18n.ts": continue
    for m in re.finditer(r'(?<![\w.])t\("((?:[^"\\\n]|\\.)+)"', p.read_text()):
        if m.group(1) not in en: errors.append(f"{p.relative_to(SRC).as_posix()}: t(\"{m.group(1)[:60]}\") is not in locales/en.ts")
# ---- display text that is not registered ----
BASE = ROOT / "tools" / "i18n_baseline.json"
SKIP = ("/compiler/", "/math/", "kernel", "/locales/")
KIND = re.compile(r'(?:\b(label|title|hint|message|say|why|note|text|reason)\s*:|\b(textContent)\s*=|\b(notify|flash|refuse)\()\s*(?:"((?:[^"\\\n]|\\.){3,})"|\'((?:[^\'\\\n]|\\.){3,})\'|`((?:[^`\\]|\\.){3,})`)')
PROSE = re.compile(r'"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`')
def norm(t):
    """the key of a text: `${expr}` pieces are {0}, {1}, ... in order; escapes are plain"""
    n = [0]
    def piece(m):
        k = n[0]; n[0] += 1; return "{" + str(k) + "}"
    out, i, res = t, 0, ""
    while i < len(out):
        if out.startswith("${", i):
            depth, j = 1, i + 2
            while j < len(out) and depth:
                depth += (out[j] == "{") - (out[j] == "}"); j += 1
            res += piece(None); i = j
        else:
            res += out[i]; i += 1
    return res.replace('\\"', '"').replace("\\'", "'").replace("\\`", "`")
def display_texts():
    out = []
    for f in sorted(SRC.rglob("*.ts")):
        rel = f.relative_to(SRC).as_posix()
        if any(x in "/" + rel for x in SKIP): continue
        raw = f.read_text(); lines = raw.split("\n")
        c = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), raw, flags=re.S)
        c = re.sub(r"(?m)^\s*//.*$", "", c)
        for m in KIND.finditer(c):
            t = next(g for g in (m.group(4), m.group(5), m.group(6)) if g is not None)
            t = norm(t)
            if not re.search(r"[A-Za-z]{3}", re.sub(r"\{\d+\}", "", t)): continue
            if re.search(r"[;{}]\s*[\w-]+\s*:|@keyframes|=>|\bpx\b|var\(--|rgba?\(|translate\(|\w\(.*\)\s*;", re.sub(r"\{\d+\}", "", t)) or t.startswith(("@", "[", "<")): continue
            if " " not in t and not t[0].isupper(): continue
            if t.startswith(("#", ".", "/")) or re.fullmatch(r"[a-z]+(-[a-z]+)*", t): continue
            line = c.count("\n", 0, m.start()) + 1
            out.append((f"{rel}|{hashlib.sha1(t.encode()).hexdigest()[:10]}", rel, line, t, "i18n:ok" in lines[line - 1]))
        # prose anywhere (an object value, a return, a variable): a string of three words or more that reads as a sentence is a text shown to people
        for m in PROSE.finditer(c):
            t = norm(next(g for g in m.groups() if g is not None))
            bare = re.sub(r"\{\d+\}", "", t)
            if len(t.split()) < 2 or not re.match(r"[A-Za-z{(\"']", t) or t[0] == "'": continue
            # a text with pieces of its own (`${...}`) is a message from two words on ("Keys now: {0}"); a plain string needs three
            need = 2 if re.search(r"\{\d+\}", t) and m.group(2) is not None else 3
            if sum(1 for w_ in t.split() if len(re.findall(r"[A-Za-z]", re.sub(r"\{\d+\}", "", w_))) >= 2) < need: continue
            if sum(ch.isalpha() or ch == " " for ch in bare) < 0.75 * max(1, len(bare)): continue
            if re.search(r"[;{}]\s*[\w-]+\s*:|=>|\bpx\b|var\(--|rgba?\(|translate\(|\w\(.*\)\s*;|https?:|\.ts\b|\bfunction\b|\breturn\b|\bconst\b", bare): continue
            line = c.count("\n", 0, m.start()) + 1
            src = lines[line - 1]
            if re.search(r"console\.|throw new Error|assert|\bi18n:ok\b|\bt\(", src) and "i18n:ok" not in src: continue
            if any(o[1] == rel and o[3] == t for o in out): continue
            out.append((f"{rel}|{hashlib.sha1(t.encode()).hexdigest()[:10]}", rel, line, t, "i18n:ok" in src))
    return out
found = display_texts()
shown_now = {t for k, rel, line, t, ok in found}
for s_ in maybe_gone:
    if s_ not in shown_now: errors.append(f"en.ts: «{s_}» is not in the code as written: the English changed? change it in every language too")
reg = set(en)
base = json.loads(BASE.read_text()) if BASE.exists() else {}
live = {k for k, *_ in found}
if "--list" in sys.argv:
    for k, rel, line, t, ok in found:
        if t not in reg and not ok: print(f"{'baseline' if k in base else 'NEW':8} {rel}:{line}  {t[:100]}")
    sys.exit(0)
if "--init" in sys.argv and not base:
    BASE.write_text(json.dumps({k: t[:140] for k, rel, line, t, ok in sorted(found) if t not in reg and not ok}, indent=1, ensure_ascii=False) + "\n"); print("baseline made"); sys.exit(0)
if "--export" in sys.argv:  # every display text that has no translation yet, to be translated: a JSON list
    todo = sorted({t for k, rel, line, t, ok in found if t not in reg and not ok})
    Path(sys.argv[sys.argv.index("--export") + 1]).write_text(json.dumps(todo, indent=0, ensure_ascii=False) + "\n"); print(f"{len(todo)} texts exported"); sys.exit(0)
if "--merge" in sys.argv:  # {text: {es, fr, de}} is added to the tables (a piece {n} must be in each translation as in the English)
    got = json.loads(Path(sys.argv[sys.argv.index("--merge") + 1]).read_text()); langs = [p.stem for p in LOC.glob("*.ts") if p.stem != "en"]; added = []; bad = []
    for k, v in got.items():
        if k in reg: continue
        if not all(isinstance(v.get(l), str) and v[l].strip() and sorted(re.findall(r"\{\d+\}", v[l])) == sorted(re.findall(r"\{\d+\}", k)) for l in langs): bad.append(k); continue
        added.append(k)
    q = lambda x: json.dumps(x, ensure_ascii=False)
    if added:
        t = (LOC / "en.ts").read_text(); (LOC / "en.ts").write_text(t.replace("\n];", "\n" + "".join(f"  {q(k)},\n" for k in added) + "];"))
        for l in langs:
            t = (LOC / f"{l}.ts").read_text().rstrip(); (LOC / f"{l}.ts").write_text(t[:-2].rstrip() + "\n" + "".join(f"  {q(k)}: {q(got[k][l])},\n" for k in added) + "};\n")
    print(f"{len(added)} added, {len(bad)} refused (a language missing, empty or its {{n}} pieces differ)"); [print("  refused:", b[:90]) for b in bad[:20]]; sys.exit(0)
if "--update" in sys.argv:
    keep = {k: v for k, v in base.items() if k in live and not any(t in reg for kk, rel, line, t, ok in found if kk == k)}
    BASE.write_text(json.dumps(dict(sorted(keep.items())), indent=1, ensure_ascii=False) + "\n"); print(f"baseline: {len(keep)} entries ({len(base) - len(keep)} dropped)"); sys.exit(0)
for k, rel, line, t, ok in found:
    if t not in reg and not ok and k not in base:
        errors.append(f"{rel}:{line} text shown to people that is not registered for translation: «{t[:80]}» (add it to locales/en.ts and each language, or `// i18n:ok <reason>`)")
untranslated = len([1 for k in base if k in live])
for e in errors: print("ERROR:", e)
if errors: sys.exit(1)
print(f"OK: {len(en)} texts in {len(list(LOC.glob('*.ts'))) - 1} languages; {untranslated} more display texts are in the baseline, not translated yet")
