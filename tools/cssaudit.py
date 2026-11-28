"""Compare Steam's own CSS with the skin and list places the skin may be missing.

  python cssaudit.py states     Steam :hover / :focus / :active / .Active / .Selected rules that paint a
                                dark background or light text on an element the skin styles, and that
                                still win over the skin in that state (the "fine until you hover or
                                click it" kind of bug)
  python cssaudit.py modules    Steam rules that paint a dark background or light text on classes the
                                skin never mentions, grouped by Steam module, Big Picture / Deck / VR /
                                overlay rules left out. A checklist of areas nobody has looked at yet.

Reads Steam's CSS from steamui/css and the hashed-class table from classmap.json
("python steamclass.py export"). Reports are also written to tools/out/.
This only reads CSS: whether an element really shows up, and whether a broader skin rule
already fixes it, still has to be checked in the client (uicheck.py).
"""
import glob
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
SKIN = TOOLS.parent
STEAM_CSS = SKIN.parent.parent / 'css'
OUT = TOOLS / 'out'
sys.stdout.reconfigure(encoding='utf-8')

CMAP = json.loads((TOOLS / 'classmap.json').read_text(encoding='utf-8'))['map']
HASH_RE = re.compile(r'\.(-?[_a-zA-Z][\w-]{15,})')
GAMEPAD = re.compile(r'Gamepad|BasicUI|BigPicture|SteamDeck|SteamOS|\.VR\b|QuickAccess|MainMenu|Overlay|virtualkeyboard|\bOSK|\.gpfocus', re.I)
STATE = re.compile(r':(hover|focus-within|focus-visible|focus|active)\b|\.(Active|Selected|Focused|gpfocus)\b')
COL = re.compile(r'(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:black|white)\b)')


def name(h):
    v = CMAP.get(h)
    return v[0].split('.', 1)[1] if v else h


# --- CSS parsing ------------------------------------------------------------
def strip_comments(s):
    return re.sub(r'/\*.*?\*/', '', s, flags=re.S)


def rules(text):
    """(selector, body) for every style rule, inside @media / @supports / @layer too"""
    i, n = 0, len(text)
    while i < n:
        j = text.find('{', i)
        if j < 0:
            return
        head = text[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(text[k], 0)
            k += 1
        body = text[j + 1:k - 1]
        if head.startswith('@'):
            if head.startswith(('@media', '@supports', '@layer', '@container')):
                yield from rules(body)
        else:
            yield head, body
        i = k


def split_top(s, seps):
    """split on separators that are not inside () or []"""
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if depth == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x for x in out if x.strip()]


def last_compound(sel):
    parts = split_top(sel.replace('>', ' ').replace('+', ' ').replace('~', ' '), ' \t\n')
    return parts[-1] if parts else sel


def specificity(sel):
    s = re.sub(r':(not|is|has|where)\(', ' ', sel)   # count what is inside, roughly
    ids = len(re.findall(r'#[\w-]+', s))
    cls = len(re.findall(r'\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+', s))
    el = len(re.findall(r'(?:^|[\s>+~(])([a-zA-Z][\w-]*)', s))
    return ids, cls, el


def parse_col(c):
    c = c.strip()
    if c in ('black', 'white'):
        return (0, 0, 0, 1) if c == 'black' else (255, 255, 255, 1)
    if c.startswith('#'):
        h = c[1:]
        if len(h) in (3, 4):
            h = ''.join(x * 2 for x in h)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), (int(h[6:8], 16) / 255 if len(h) == 8 else 1)
    p = [x for x in re.split(r'[,\s/]+', c[c.find('(') + 1:-1]) if x]
    try:
        r, g, b = (float(x.rstrip('%')) for x in p[:3])
        a = float(p[3].rstrip('%')) / (100 if p[3].endswith('%') else 1) if len(p) > 3 else 1
        return r, g, b, a
    except (ValueError, IndexError):
        return None


def lum(r, g, b, a=1):
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255


def clashes(body):
    """{'bg'|'color': value} for declarations that paint dark backgrounds / light text"""
    found = {}
    for decl in body.split(';'):
        if ':' not in decl:
            continue
        prop, val = decl.split(':', 1)
        prop = prop.strip().lower()
        fam = 'bg' if prop in ('background', 'background-color', 'background-image') else 'color' if prop == 'color' else None
        if not fam:
            continue
        for c in COL.findall(val):
            pc = parse_col(c)
            if not pc:
                continue
            if fam == 'bg' and pc[3] >= 0.3 and lum(*pc) < 0.35 or fam == 'color' and pc[3] >= 0.5 and lum(*pc) > 0.7:
                found[fam] = val.strip()[:70]
                break
    return found


def decls(body):
    out = []
    for decl in body.split(';'):
        if ':' in decl:
            prop, val = decl.split(':', 1)
            prop = prop.strip().lower()
            fam = 'bg' if prop.startswith('background') else 'color' if prop == 'color' else None
            if fam:
                out.append((fam, '!important' in val))
    return out


def steam_rules():
    for path in sorted(STEAM_CSS.glob('*.css')):
        if path.name in ('library.original.css', 'virtualkeyboard.css'):
            continue
        for sel, body in rules(strip_comments(path.read_text(encoding='utf-8', errors='ignore'))):
            yield path.name, sel, body


def skin_index():
    """subject class -> list of (family, important, state-kind or None, specificity)"""
    idx = defaultdict(list)
    files = [SKIN / 'global.css', SKIN / 'libraryroot.custom.css', *sorted((SKIN / 'css').glob('*.css'))]
    for f in files:
        if not f.exists():
            continue
        for sel, body in rules(strip_comments(f.read_text(encoding='utf-8', errors='ignore'))):
            ds = decls(body)
            if not ds:
                continue
            for part in split_top(sel, ','):
                comp = last_compound(part)
                st = set(m.group(1) or m.group(2) for m in STATE.finditer(comp))
                for h in set(HASH_RE.findall(re.sub(r':not\([^)]*\)', '', comp))):
                    for fam, imp in ds:
                        idx[h].append((fam, imp, st, specificity(part)))
    return idx


def skin_classes():
    text = ''
    for f in glob.glob(str(SKIN / '**' / '*.css'), recursive=True):
        text += Path(f).read_text(encoding='utf-8', errors='ignore')
    return {h for h in HASH_RE.findall(text) if h in CMAP}


# --- commands -----------------------------------------------------------------
def cmd_states():
    idx, used = skin_index(), skin_classes()
    hits = []
    for fname, sel, body in steam_rules():
        bad = clashes(body)
        if not bad:
            continue
        for part in split_top(sel, ','):
            if GAMEPAD.search(part) or not STATE.search(part):
                continue
            comp = last_compound(part)
            subj = [h for h in HASH_RE.findall(re.sub(r':not\([^)]*\)', '', comp)) if h in used]
            if not subj:
                continue
            st = set(m.group(1) or m.group(2) for m in STATE.finditer(part))
            spec = specificity(part)
            for fam, val in bad.items():
                won = False
                for h in subj:
                    for sfam, imp, sst, sspec in idx.get(h, []):
                        if sfam != fam or (sst and not (sst & st)):
                            continue
                        if imp or sspec >= spec:     # skin loads after Steam, so a tie goes to the skin
                            won = True
                if not won:
                    hits.append((fname, part.strip(), fam, val))
    lines = [f'{len(hits)} Steam state rules still paint dark / light-text over a skinned element:', '']
    for fname, part, fam, val in hits:
        pretty = HASH_RE.sub(lambda m: '.' + name(m.group(1)), part)
        lines.append(f'{fam:5} {pretty[:150]}\n      {part[:150]}\n      -> {val}   ({fname})')
    report('states', lines)


def cmd_modules():
    used = skin_classes()
    used_mods = {v.split('.')[0] for h in used for v in CMAP[h]}
    mods = defaultdict(lambda: {'n': 0, 'classes': defaultdict(int), 'sample': []})
    for fname, sel, body in steam_rules():
        bad = clashes(body)
        if not bad:
            continue
        for part in split_top(sel, ','):
            if GAMEPAD.search(part):
                continue
            hs = [h for h in HASH_RE.findall(part) if h in CMAP]
            if not hs or any(h in used for h in hs):
                continue
            for v in CMAP[hs[-1]]:
                mod, cname = v.split('.', 1)
                d = mods[mod]
                d['n'] += 1
                d['classes'][cname] += 1
                if len(d['sample']) < 3:
                    d['sample'].append(HASH_RE.sub(lambda m: '.' + name(m.group(1)), part.strip())[:120] + '  { ' + ', '.join(f'{k}: {v}' for k, v in bad.items())[:80] + ' }')
    order = sorted(mods.items(), key=lambda kv: -kv[1]['n'])
    lines = [f'{len(order)} Steam modules have dark / light-text rules on classes the skin never mentions '
             f'({sum(1 for m, _ in order if m in used_mods)} of them are partly skinned already):', '']
    for mod, d in order:
        top = sorted(d['classes'].items(), key=lambda kv: -kv[1])[:8]
        lines.append(f"[{mod}] {d['n']} rules{'  (partly skinned)' if mod in used_mods else ''}: " + ', '.join(c for c, _ in top))
        lines += ['      ' + s for s in d['sample']]
    report('modules', lines)


def report(kind, lines):
    OUT.mkdir(exist_ok=True)
    path = OUT / f'cssaudit-{kind}.txt'
    path.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines[:400]))
    if len(lines) > 400:
        print(f'... {len(lines) - 400} more lines in {path}')
    print(f'\nreport: {path}')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'states': cmd_states, 'modules': cmd_modules}.get(cmd, lambda: print(__doc__))()
