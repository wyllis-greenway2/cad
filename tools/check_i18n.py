#!/usr/bin/env python3
"""The languages stay one set (`q_languages`, `in_3036`): a read of the files, nothing is run.

  python3 tools/check_i18n.py

Errors (exit 1): a text of `app/src/locales/en.ts` that is no longer in the code as written (the English was changed, so every translation of it is out of date: change it in `en.ts`
and in each language); a language with a text missing, or one the English does not have; a translation with other `{0}` pieces than its English; a translation that is empty.
A text shown to people (a `label:`, `title:`, `hint:`, `message:`, `say:`, `why:`, `note:`, `text:` or `reason:` string, `textContent =`, `notify(`, `flash(`, `refuse(`) that is neither in `locales/en.ts` nor `t("...")`-wrapped nor in
`tools/i18n_baseline.json` (the texts that were not translated yet when the check was made: it only ever shrinks) is an error: register it (`en.ts` and each language) or mark the line `// i18n:ok <reason>` (a unit, a name, a formula).
  --list     every display text not yet registered
  --update   rewrite the baseline: it only ever loses entries
Every `.ts` and `.mjs` file is also read literal by literal (`tools/i18n_scan.py`), the kernel's and the compiler's included: a string or template of two words or more, or a name in a name table (`.part(`,
`label:`, `short:`, `title:`, a field `F(...)`, `choices:`, the hole words), must be in `en.ts`, on a line marked `i18n:ok`, or in `tools/i18n_exempt.json` with the reason people never see it.
A text of the Settings page's short kinds (a section title, a row's name, an option, a button) that is in the code and not in `en.ts` is also an error: it is not translated yet.
"""
import hashlib, json, re, sys
from pathlib import Path
from i18n_scan import literals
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
code = "\n".join(p.read_text() for p in [*SRC.rglob("*.ts"), *SRC.rglob("*.mjs")] if "locales" not in p.parts)
written = {t for p in [*SRC.rglob("*.ts"), *SRC.rglob("*.mjs")] if "locales" not in p.parts and p.name != "i18n.ts" for _, _, t, _ in literals(p.read_text())}
maybe_gone = [s for s in en if s not in written and ('"' + s + '"') not in code and ('"' + s.replace('"', '\\"') + '"') not in code]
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
# (a CSS declaration names a CSS property after the start, `;` or `{`: "mm; 0: ..." and "{0} pieces: too many" are sentences, not style sheets)
CSS = (r'(?:^|[;{"\'])\s*(?:--[\w-]+|-webkit-[\w-]+|(?:align|animation|background|border|box|flex|font|grid|justify|margin|max|min|outline|overflow|padding|stroke|text|transition|word|scroll)(?:-[\w-]+)?'
       r'|appearance|bottom|color|content|cursor|display|fill|filter|gap|height|inset|left|letter-spacing|line-height|object-fit|opacity|pointer-events|position|resize|right|rotate|scale|top|touch-action|transform|translate|user-select|vertical-align|visibility|white-space|width|will-change|z-index)\s*:')
# ---- display text that is not registered ----
BASE = ROOT / "tools" / "i18n_baseline.json"
SKIP = ("/compiler/", "/math/", "kernel", "/locales/")
KIND = re.compile(r'(?:\b(label|title|hint|message|say|why|note|text|reason)\s*:|\b(textContent)\s*=|\b(notify|flash|refuse)\()\s*(?:"((?:[^"\\\n]|\\.){3,})"|\'((?:[^\'\\\n]|\\.){3,})\'|`((?:[^`\\]|\\.){3,})`)')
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
            if re.search(CSS + r"|@keyframes|=>|\bpx\b|var\(--|rgba?\(|translate\(|\w\(.*\)\s*;", re.sub(r"\{\d+\}", "", t)) or t.startswith(("@", "[", "<")): continue
            if " " not in t and not t[0].isupper(): continue
            if t.startswith(("#", ".", "/")) or re.fullmatch(r"[a-z]+(-[a-z]+)*", t): continue
            line = c.count("\n", 0, m.start()) + 1
            out.append((f"{rel}|{hashlib.sha1(t.encode()).hexdigest()[:10]}", rel, line, t, "i18n:ok" in lines[line - 1]))
    return out
# ---- every other text of the app: the kernel's own reasons (.mjs, compiler/), prose anywhere, and the names it gives things ----
EXEMPT = ROOT / "tools" / "i18n_exempt.json"   # {text: why it is not shown to people, or is not to be translated}
NOT_TEXT = re.compile(CSS + r'|=>|\bpx\b|var\(--|rgba?\(|translate\(|https?:|<\w|/>|\bfunction\s*[\w$]*\(|\bconst\s+[\w$\[{]+\s*=|\d(px|em|ms)\b|^\(prefers-|^\(pointer:|^:scope|\bvarying\b|\buniform\b|[\w-]+="|="\{')
# (the places that name a part, a choice, a field, a hole: one word is enough there)
NAMES = [r'\.part\(\s*', r'\bf\(\s*"\w+",\s*', r'\b(?:cardBtn|spinner\.wrap|\.begin)\(\s*', r'\n\s*\[(?="[^"\n]*", \[")', r'\b(?:label|short|sizeLabel|part|title)\s*:\s*', r'\bF\(\s*"\w+",\s*', r'\bF\(\s*"\w+",\s*(?:"[^"\n]*"|\w+),\s*']
HINTS = [r'\bF\(\s*"\w+",\s*(?:"[^"\n]*"|\w+),\s*']
NAME_LISTS = [r'\bchoices\s*:\s*\[([^\]\n]*)\]', r'\b(?:CAM_)?FIELDS\b[^=\n]*=\s*\{([^\n]*)\}', r'\bcamFieldsOf\b[^\n]*?\[\.\.\.CAM_FIELDS\.geneva,([^\]\n]*)\]', r'\bRECEIVER_WORDS\b[^=\n]*=\s*\{([^}\n]*)\}']
def field_texts(s, lits):
    """the starts of the literals in the label and hint arguments of every `F(key, label, hint)`, a choice between two hints included (not a literal that is only compared)"""
    ends, at, out = {a: b for a, b, t, k in lits}, {a: t for a, b, t, k in lits}, set()
    for m in re.finditer(r'\bF\(', s):
        i, depth, arg = m.end(), 0, 0
        while i < len(s):
            if i in ends:
                if arg in (1, 2) and re.search(r"[A-Za-z]{3}", at[i]) and not re.search(r"[=!]==\s*$", s[:i]) and not re.match(r"\s*[=!]==", s[ends[i]:]): out.add(i)
                i = ends[i]; continue
            c = s[i]
            if c in "([{": depth += 1
            elif c in ")]}":
                if depth == 0: break
                depth -= 1
            elif c == "," and depth == 0: arg += 1
            i += 1
    return out
def app_files():
    for f in sorted([*SRC.rglob("*.ts"), *SRC.rglob("*.mjs")]):
        if "locales" in f.parts or f.name.endswith((".d.ts", ".d.mts")): continue
        yield f
def sweep(known, exempt):
    """[(file, line, text)] of the sentences and names that are neither registered nor exempt"""
    out, seen = [], set()
    for f in app_files():
        s = f.read_text(); rel = f.relative_to(SRC).as_posix(); lits = literals(s)
        at = {a: t for a, b, t, k in lits}
        names = set()
        for pat in NAMES:
            for m in re.finditer(pat, s):
                t = at.get(m.end())
                if t is not None and re.match(r"[A-Z][a-z]{2}", t): names.add(m.end())
        for pat in HINTS:  # (a field's hint is shown however it starts and however many numbers it holds)
            for m in re.finditer(pat, s):
                t = at.get(m.end())
                if t is not None and re.search(r"[A-Za-z]{3}", t): names.add(m.end())
        names |= field_texts(s, lits)
        for pat in NAME_LISTS:
            for m in re.finditer(pat, s):
                names |= {a for a, b, t, k in lits if m.start(1) <= a < m.end(1) and re.match(r"[A-Z][a-z]{2}", t)}
        for a, b, t, k in lits:
            if t in known or t in exempt: continue
            bare = re.sub(r"\{\d+\}", "", t)
            if not re.search(r"[A-Za-z]{3}", bare): continue
            ls = s.rfind("\n", 0, a) + 1; le = s.find("\n", a)
            if "i18n:ok" in s[ls:le if le >= 0 else len(s)]: continue
            if a not in names:
                if sum(1 for w in t.split() if len(re.findall(r"[A-Za-z]", re.sub(r"\{\d+\}", "", w))) >= 2) < 2: continue
                if NOT_TEXT.search(t) or sum(c.isalpha() or c == " " for c in bare) < 0.7 * len(bare): continue
                if re.search(r"(console\.\w+|\bstage)\($", s[ls:a]): continue
            elif NOT_TEXT.search(t): continue
            if (rel, t) not in seen: seen.add((rel, t)); out.append((rel, s.count("\n", 0, a) + 1, t))
    return out
found = display_texts()
shown_now = {t for k, rel, line, t, ok in found}
for s_ in maybe_gone:
    if s_ not in shown_now: errors.append(f"en.ts: «{s_}» is not in the code as written: the English changed? change it in every language too")
reg = set(en)
base = json.loads(BASE.read_text()) if BASE.exists() else {}
live = {k for k, *_ in found}
exempt = json.loads(EXEMPT.read_text()) if EXEMPT.exists() else {}
swept = sweep(reg, exempt)
if "--list" in sys.argv:
    for rel, line, t in swept: print(f"SWEEP    {rel}:{line}  {json.dumps(t, ensure_ascii=False)}")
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
for t, why in exempt.items():
    if t not in written: errors.append(f"tools/i18n_exempt.json: «{t[:80]}» is not in the code: take it out")
    if not str(why).strip(): errors.append(f"tools/i18n_exempt.json: «{t[:80]}» has no reason")
for rel, line, t in swept:
    errors.append(f"{rel}:{line} a sentence or a name that is not registered for translation: «{t[:90]}» (add it to locales/en.ts and each language; `// i18n:ok <reason>` or tools/i18n_exempt.json if people never see it; a sentence built from fragments is written as whole sentences)")
for k, rel, line, t, ok in found:
    if t not in reg and not ok and k not in base:
        errors.append(f"{rel}:{line} text shown to people that is not registered for translation: «{t[:80]}» (add it to locales/en.ts and each language, or `// i18n:ok <reason>`)")
untranslated = len([1 for k in base if k in live])
for e in errors: print("ERROR:", e)
if errors: sys.exit(1)
print(f"OK: {len(en)} texts in {len(list(LOC.glob('*.ts'))) - 1} languages; {untranslated} more display texts are in the baseline, not translated yet")
