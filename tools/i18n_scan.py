"""A small reader of TypeScript / JavaScript source for `check_i18n.py`: every string and template literal, with comments and regular expressions passed over (a quote inside one of them cannot unbalance the read)."""
import re

_BEFORE_REGEX = set("(,=:[!&|?{};+-*%<>~^")
_WORDS_BEFORE_REGEX = {"return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"}


def literals(src):
    """[(start, end, text, kind)] of every literal; `kind` is '"', "'" or '`'; a template's `${...}` pieces are {0}, {1}, ... and the literals inside them are listed too"""
    out = []
    _code(src, 0, out, False)
    out.sort()
    return out


def _unescape(s):
    return re.sub(r"\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)", _esc, s, flags=re.S)


def _esc(m):
    e = m.group(1)
    if e.startswith("u{"): return chr(int(e[2:-1], 16))
    if e[0] in "ux" and len(e) > 1: return chr(int(e[1:], 16))
    return {"n": "\n", "t": "\t", "r": "\r", "0": "\0", "\n": ""}.get(e, e)


def _code(s, i, out, inside):
    """read code from i; inside a `${`, stop after the brace that closes it"""
    n, depth, last, word = len(s), 0, "(", ""
    while i < n:
        c = s[i]
        if c.isspace(): i += 1; continue
        if s.startswith("//", i):
            j = s.find("\n", i); i = n if j < 0 else j; continue
        if s.startswith("/*", i):
            j = s.find("*/", i + 2); i = n if j < 0 else j + 2; continue
        if c in "\"'":
            j = i + 1
            while j < n and s[j] != c and s[j] != "\n": j += 2 if s[j] == "\\" else 1
            out.append((i, j + 1, _unescape(s[i + 1:j]), c)); i = j + 1; last, word = "a", ""; continue
        if c == "`":
            j, text, k = i + 1, "", 0
            while j < n and s[j] != "`":
                if s[j] == "\\": text += s[j:j + 2]; j += 2
                elif s.startswith("${", j): j = _code(s, j + 2, out, True); text += "{%d}" % k; k += 1
                else: text += s[j]; j += 1
            out.append((i, j + 1, _unescape(text), "`")); i = j + 1; last, word = "a", ""; continue
        if c == "/" and (last in _BEFORE_REGEX or word in _WORDS_BEFORE_REGEX):
            j, cls = i + 1, False
            while j < n and s[j] != "\n" and (cls or s[j] != "/"):
                if s[j] == "\\": j += 1
                elif s[j] == "[": cls = True
                elif s[j] == "]": cls = False
                j += 1
            i = j + 1; last, word = "a", ""; continue
        if c.isalnum() or c in "_$":
            j = i
            while j < n and (s[j].isalnum() or s[j] in "_$"): j += 1
            word, last, i = s[i:j], "a", j; continue
        if c == "{": depth += 1
        elif c == "}":
            if inside and depth == 0: return i + 1
            depth -= 1
        if c == "!" and last in ("a", ")", "]") and word not in _WORDS_BEFORE_REGEX and i and not s[i - 1].isspace() and not s.startswith("!=", i): i += 1; continue  # (TypeScript's "not null", after which a slash is a division)
        last, word, i = c, "", i + 1
    return i
