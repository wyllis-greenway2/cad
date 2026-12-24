#!/usr/bin/env python3
"""The app's explaining text stays short (`dec_words_brief`, `in_2880`): a read of the source, nothing is run.

  python3 tools/check_words.py           errors (exit 1): a string over its kind's limit that is not in the baseline and has no reason beside it;
                                         a ring item name of more than 2 words that is not in the baseline
  python3 tools/check_words.py --list    every string over a limit, with its words (baseline ones marked)
  python3 tools/check_words.py --update  rewrite the baseline: it only ever loses entries (a string that was shortened); a new one is refused

Limits, in words (a `${...}` piece counts as one): a tooltip (`title`) 8; a tutorial sentence (`say`) 20; a notice, refusal or message 15; a hint 25.
The ring's item names are 2 words or fewer (`in_2889`). Not looked at: the kernel, the maths, the compiler, the tutorial's built sentences (`gameSay`).

A string that has to be long says why on its own line: `// words:ok <reason>`. A string that was long before this check is in `tools/words_baseline.json`;
the aim is for that list to shrink, never to grow.
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "app" / "src"
BASELINE = ROOT / "tools" / "words_baseline.json"
SKIP = ("/compiler/", "/math/", "kernel", "interaction/annotations.ts")
Q = r'(?:"((?:[^"\\\n]|\\.){3,})"|`((?:[^`\\]|\\.){3,})`|\'((?:[^\'\\\n]|\\.){3,})\')'
KINDS = [  # (kind, limit, pattern)
    ("tooltip", 8, re.compile(r'(?:\btitle\s*[:=]|\.title\s*=|setAttribute\(\s*"title"\s*,)\s*' + Q)),
    ("tutorial", 20, re.compile(r'\bsay\s*:\s*' + Q)),
    ("hint", 25, re.compile(r'\bhint\s*:\s*' + Q)),
    ("message", 15, re.compile(r'(?:\b(?:message|text|why|note|reason)\s*:|\b(?:notify|flash|refuse|msg)\()\s*' + Q)),
]
RING = re.compile(r'\blabel:\s*"((?:[^"\\]|\\.)*)"')
RING_LIMIT = 2


def words(t: str) -> int:
    return len(re.sub(r"\$\{[^}]*\}", "X", t).split())


def key(file: str, kind: str, text: str) -> str:
    return f"{file}|{kind}|{hashlib.sha1(text.encode()).hexdigest()[:10]}"


def scan():
    """every string over its limit: (key, file, line, kind, words, limit, text, has_reason)"""
    out = []
    for f in sorted(SRC.rglob("*.ts")):
        rel = f.relative_to(SRC).as_posix()
        if any(x in "/" + rel for x in SKIP):
            continue
        raw = f.read_text()
        s = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), raw, flags=re.S)  # (block comments blanked, lines kept)
        s = re.sub(r"(?m)^\s*//.*$", "", s)
        lines = raw.split("\n")
        for kind, limit, rx in KINDS:
            for m in rx.finditer(s):
                t = next(g for g in m.groups() if g)
                if " " not in t:
                    continue
                if kind == "tutorial" and not rel.endswith("guide/lessons.ts"):
                    continue
                n = words(t)
                if n <= limit:
                    continue
                line = s.count("\n", 0, m.start()) + 1
                out.append((key(rel, kind, t), rel, line, kind, n, limit, t, "words:ok" in lines[line - 1]))
        if rel == "interaction/control/pointer.ts":
            i = s.find("const LEAVES:")
            j = s.find("\n];", i) if i >= 0 else -1
            blk = s[i:j] if i >= 0 and j > i else ""
            for m in RING.finditer(blk):
                t = m.group(1)
                if words(t) > RING_LIMIT:
                    line = s.count("\n", 0, i + m.start()) + 1
                    out.append((key(rel, "ring", t), rel, line, "ring", words(t), RING_LIMIT, t, "words:ok" in lines[line - 1]))
    return out


def load_baseline() -> dict:
    return json.loads(BASELINE.read_text()) if BASELINE.exists() else {}


def main() -> int:
    args = sys.argv[1:]
    found = scan()
    base = load_baseline()
    live = {k for k, *_ in found}
    new = [x for x in found if x[0] not in base and not x[7]]
    if "--list" in args:
        for k, rel, line, kind, n, limit, t, ok in found:
            tag = "baseline" if k in base else "reason" if ok else "NEW"
            print(f"{tag:8} {kind:8} {n:3}>{limit:<3} {rel}:{line}  {t[:110]}")
        print(f"{len(found)} over a limit, {len(new)} new, {len([k for k in base if k not in live])} in the baseline that are short now")
        return 0
    if "--update" in args:
        if new:
            print("refused: these are over a limit and not in the baseline (shorten them, or give a reason: // words:ok <reason>):")
            for k, rel, line, kind, n, limit, t, ok in new:
                print(f"  {rel}:{line} {kind} {n}>{limit}: {t[:100]}")
            return 1
        keep = {k: v for k, v in base.items() if k in live}
        BASELINE.write_text(json.dumps(dict(sorted(keep.items())), indent=1, ensure_ascii=False) + "\n")
        print(f"baseline: {len(keep)} entries ({len(base) - len(keep)} dropped)")
        return 0
    if "--init" in args and not base:  # (the first baseline: what was long when the check was made)
        init = {k: {"kind": kind, "words": n, "text": t[:140]} for k, rel, line, kind, n, limit, t, ok in found if not ok}
        BASELINE.write_text(json.dumps(dict(sorted(init.items())), indent=1, ensure_ascii=False) + "\n")
        print(f"baseline made: {len(init)} entries")
        return 0
    errors = [f"{rel}:{line} {kind} text of {n} words (limit {limit}): {t[:100]}" for k, rel, line, kind, n, limit, t, ok in new]
    stale = [k for k in base if k not in live]
    for e in errors:
        print("ERROR", e)
    if errors:
        print(f"{len(errors)} string(s) over a limit: shorten them, or say why beside the string with // words:ok <reason> (dec_words_brief)")
        return 1
    print(f"OK: {len(found)} strings over a limit are in the baseline or have a reason; {len(stale)} baseline entries are short now (python3 tools/check_words.py --update drops them)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
