"""Steam hashed class name helper for this skin.

Steam builds its UI with CSS modules, so a class such as `Container` in the
library sidebar ships as a hash. Until Dec 2026 Steam was a webpack build
(`_3x1HklzyDs4TEjACrRO2tB`, readable names kept in the JS). Since client
11347972 it is a Vite build: classes look like `sLdtmSh8EWA-` and most
readable names are gone, because each class became its own constant. Only
modules the code uses as a whole (`styles[name]`) still carry names.
`export` reads steamui/ on disk (no running client needed) and records every
class Steam defines, plus the names it can still find.

The webpack -> Vite switch renamed every class. It was migrated by matching
Steam's old CSS (SteamDatabase/SteamTracking, ClientExtracted/steamui/css at
the last webpack commit) against the new CSS rule by rule: same selector
shape, same declarations once colours, gradients and media queries are
normalised. Then each leftover module was matched within its own rules.
Vite hashes stay the same from build to build, so this should rarely be needed.
names.json keeps the readable names that switch would have lost.

To look for parts of Steam the skin misses: crawl.mjs (walks through the pages)
and cssprobe.mjs (checks every dark or light rule in Steam's CSS).

  python steamclass.py export              read the class table from steamui/ -> classmap.json
  python steamclass.py hash <hash> ...     hashed class -> readable name(s)
  python steamclass.py name <Name> [pre]   readable name -> hashed class(es) (optional hash prefix)
  python steamclass.py check               list hashed classes in the skin that Steam no longer has
  python steamclass.py snapshot            remember what every class used by the skin is called
  python steamclass.py migrate [--write]   after a Steam update: map dead classes to their new hash

Typical update flow after Steam changes its UI:
  python steamclass.py export
  python steamclass.py check
  python steamclass.py migrate            (review the proposed replacements)
  python steamclass.py migrate --write    (apply them to css/ and js/)
  python steamclass.py snapshot           (record the new state)
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
SKIN = TOOLS.parent
STEAMUI = SKIN.parent.parent
MAP_FILE = TOOLS / 'classmap.json'
SNAP_FILE = TOOLS / 'selectors.snapshot.json'
NAMES_FILE = TOOLS / 'names.json'  # readable names saved from the last webpack build, for cssprobe.mjs too
# webkit.css styles the store's web pages; their classes are not in the client
SKIN_FILES = sorted([*SKIN.glob('*.css'), *(SKIN / 'css').glob('*.css'), *(SKIN / 'js').glob('*.js')])
SKIN_FILES = [f for f in SKIN_FILES if f.name != 'webkit.css']

sys.stdout.reconfigure(encoding='utf-8')


def load_map():
    if not MAP_FILE.exists():
        sys.exit('classmap.json not found - run "python steamclass.py export" with Steam running first.')
    return json.loads(MAP_FILE.read_text(encoding='utf-8'))


def strip_comments(text):
    return re.sub(r'/\*.*?\*/', '', text, flags=re.S)


VITE_HASH = r'_?[A-Za-z0-9_-]{10,11}-'


def looks_hashed(token, known):
    if token in known:
        return True
    if re.fullmatch(VITE_HASH, token):
        return True
    return len(token) >= 16 and bool(re.search(r'\d', token) and re.search(r'[A-Z]', token) and re.search(r'[a-z]', token))


def skin_hashes(known):
    """Return {hash: [files]} for hashed-looking class names used in the skin.
    Classes the snapshot already knows count too, so one whose module is not
    loaded in this Steam session is neither missed nor dropped from it."""
    known = set(known) | set(load_snapshot()['classes'])
    found = {}
    for f in SKIN_FILES:
        text = strip_comments(f.read_text(encoding='utf-8'))
        if f.suffix == '.css':
            tokens = re.findall(r'\.([_a-zA-Z0-9-]{12,32})(?![\w-])', text)
        else:
            tokens = re.findall(r"['\".\s]([_a-zA-Z0-9-]{12,32})(?![\w-])", text)
        for tok in tokens:
            if looks_hashed(tok, known):
                found.setdefault(tok, set()).add(f.relative_to(SKIN).as_posix())
    return {k: sorted(v) for k, v in sorted(found.items())}


def readable(names):
    return ', '.join(n.split('.', 1)[1] for n in names)


def export_vite():
    """Read the class table out of the Vite bundle in steamui/ (no client needed).
    valid: every class Steam's CSS or JS defines. map/mods: the classes whose
    readable name survived (modules kept as an object, {Name: const, ...})."""
    key = r'(?:[\w$]+|"[^"\\]*")'
    val = r'(?:[\w$]+|`[^`\\]*`)'
    const = re.compile(r'([\w$]+)=`(' + VITE_HASH + r'(?: ' + VITE_HASH + r')*)`')
    obj = re.compile(r'\{(' + key + ':' + val + r'(?:,' + key + ':' + val + r')+)\}')
    entry = re.compile('(' + key + '):(' + val + ')')
    valid, out, mods = set(), {}, {}
    for f in sorted((STEAMUI / 'css').glob('*.css')):
        valid |= set(re.findall(r'\.(' + VITE_HASH + r')(?![\w-])', f.read_text(encoding='utf-8')))
    for f in sorted([*STEAMUI.glob('chunk~*.js'), STEAMUI / 'library.js']):
        text = f.read_text(encoding='utf-8')
        consts = dict(const.findall(text))
        for v in consts.values():
            valid |= set(v.split(' '))
        for m in obj.finditer(text):
            entries = {}
            for k, v in entry.findall(m.group(1)):
                if v.startswith('`'):
                    v = v.strip('`')
                    if v and all(re.fullmatch(VITE_HASH, p) for p in v.split(' ')):
                        entries[k.strip('"')] = v
                elif v in consts:
                    entries[k.strip('"')] = consts[v]
            if len(entries) < 2:
                continue
            mid = f'{f.stem.replace("chunk~", "")}@{m.start()}'
            mods[mid] = entries
            for k, v in entries.items():
                for cls in v.split(' '):
                    out.setdefault(cls, []).append(f'{mid}.{k}')
    return {'count': len(out), 'modules': len(mods), 'map': out, 'mods': mods, 'valid': sorted(valid)}


def cmd_export():
    if (STEAMUI / 'library.js').exists() and '__vite__' in (STEAMUI / 'library.js').read_text(encoding='utf-8')[:200]:
        data = export_vite()
        MAP_FILE.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
        print(f"saved {MAP_FILE.name}: {len(data['valid'])} classes, {data['count']} of them with a readable name "
              f"({data['modules']} modules)")
        return
    out = subprocess.run(['node', str(TOOLS / 'cdp.mjs'), 'SharedJSContext', 'evalfile', str(TOOLS / 'page' / 'classmap.js')],
                         capture_output=True, text=True, encoding='utf-8')
    if out.returncode != 0 or not out.stdout.lstrip().startswith('{'):
        sys.exit(out.stderr or out.stdout)
    data = json.loads(out.stdout)
    MAP_FILE.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    print(f"saved {MAP_FILE.name}: {data['count']} classes from {data['modules']} modules")


def cmd_hash(args):
    d = load_map()
    m, valid = d['map'], set(d.get('valid', []))
    names = json.loads(NAMES_FILE.read_text(encoding='utf-8')) if NAMES_FILE.exists() else {}
    for h in args:
        h = h.lstrip('.')
        print(f'{h}  ->  {readable(m[h]) if h in m else names[h].split(".", 1)[1] if h in names else "(exists, name not kept)" if h in valid else "(not in current Steam)"}')


def cmd_name(args):
    d = load_map()
    name, prefix = args[0], (args[1] if len(args) > 1 else '')
    for mid, keys in d['mods'].items():
        v = keys.get(name)
        if v and v.startswith(prefix):
            siblings = ', '.join(k for k in list(keys)[:8] if k != name)
            print(f'{name}: {v}    (module {mid}: {siblings} ...)')


def cmd_check():
    d = load_map()
    m = d['map']
    known = set(m) | set(d.get('valid', []))
    used = skin_hashes(known)
    dead = {h: f for h, f in used.items() if h not in known}
    print(f'{len(used)} hashed classes used by the skin, {len(used) - len(dead)} still exist in Steam, {len(dead)} missing.')
    for h, files in dead.items():
        print(f'  missing  {h}   in {", ".join(files)}')
    if dead:
        print('\nSome may only exist on pages not opened yet in this Steam session (Steam loads UI code lazily);'
              '\nopen those pages, run "export" again, then "migrate".')


def load_snapshot():
    if not SNAP_FILE.exists():
        return {'modules': {}, 'classes': {}}
    return json.loads(SNAP_FILE.read_text(encoding='utf-8'))


def save_snapshot(snap, used):
    snap['classes'] = {h: v for h, v in sorted(snap['classes'].items()) if h in used}
    live = {v[1] for v in snap['classes'].values()}
    snap['modules'] = {k: v for k, v in sorted(snap['modules'].items()) if k in live}
    SNAP_FILE.write_text(json.dumps(snap, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def cmd_snapshot():
    """For every class the skin uses, remember its readable name and the
    names of the other classes in the same Steam module (used to find the
    same module again after Steam renames everything)."""
    d = load_map()
    m, mods = d['map'], d['mods']
    snap = load_snapshot()
    used = skin_hashes(m)
    for h in used:
        if h not in m:
            continue  # keep whatever an older snapshot knew about it
        mid, key = m[h][0].split('.', 1)
        keys = sorted(mods[mid].keys())
        sig = hashlib.sha1('|'.join(keys).encode()).hexdigest()[:10]
        snap['modules'][sig] = keys
        snap['classes'][h] = [key, sig]
    save_snapshot(snap, used)
    print(f"snapshot of {len(snap['classes'])} classes ({len(snap['modules'])} modules) saved to {SNAP_FILE.name}")


def cmd_migrate(args):
    write = '--write' in args
    d = load_map()
    m, mods = d['map'], d['mods']
    if not SNAP_FILE.exists():
        sys.exit('selectors.snapshot.json not found - it must be made with "snapshot" before Steam updates.')
    snap = load_snapshot()
    used = skin_hashes(m)
    plan = {}
    for h in used:
        if h in m:
            continue
        entry = snap['classes'].get(h)
        if not entry:
            print(f'  ?  {h}: not in the snapshot, look it up by hand')
            continue
        key, sig = entry
        old = set(snap['modules'][sig])
        best, best_score = None, 0.0
        for keys in mods.values():
            if key not in keys:
                continue
            new = set(keys)
            score = len(old & new) / len(old | new)
            if score > best_score:
                best, best_score = keys[key].split(' ')[0], score
        if best and best_score >= 0.5:
            plan[h] = best
            print(f'  {h} -> {best}   ({key}, module match {best_score:.0%})')
        else:
            print(f'  ?  {h} ({key}): no confident match')
    if not plan:
        print('nothing to migrate')
        return
    if not write:
        print(f'\n{len(plan)} replacement(s) proposed. Run with --write to apply.')
        return
    for f in SKIN_FILES:
        text = f.read_text(encoding='utf-8')
        new_text = text
        for old_h, new_h in plan.items():
            new_text = re.sub(r'(?<![\w-])' + re.escape(old_h) + r'(?![\w-])', new_h, new_text)
        if new_text != text:
            f.write_text(new_text, encoding='utf-8', newline='\n')
            print('updated', f.relative_to(SKIN).as_posix())
    for old_h, new_h in plan.items():
        snap['classes'][new_h] = snap['classes'][old_h]
    save_snapshot(snap, skin_hashes(m))


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ('-h', '--help', 'help'):
        print(__doc__)
        return
    cmd, args = sys.argv[1], sys.argv[2:]
    {
        'export': lambda: cmd_export(),
        'hash': lambda: cmd_hash(args),
        'name': lambda: cmd_name(args),
        'check': lambda: cmd_check(),
        'snapshot': lambda: cmd_snapshot(),
        'migrate': lambda: cmd_migrate(args),
    }.get(cmd, lambda: print(__doc__))()


if __name__ == '__main__':
    main()
