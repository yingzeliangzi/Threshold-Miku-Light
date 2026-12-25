// Runs in a headless page that has Steam's CSS and the skin's CSS loaded (see ../cssprobe.mjs).
// For every Steam rule that paints a dark background or light text, build the elements its selector
// asks for, and look at what the finished cascade gives them. States (:hover, :focus ...) were turned
// into classes beforehand, so they can be built like anything else.
(() => {
  const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const sat = (c) => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;
  const colours = (s) => [...(s || '').matchAll(/rgba?\(([^)]+)\)/g)].map((m) => { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; });
  const isDark = (c) => c[3] >= 0.35 && (lum(c) < 0.18 || (lum(c) < 0.35 && sat(c) < 0.25));
  const isLight = (c) => c[3] >= 0.5 && lum(c) > 0.72;

  // --- selector -> compounds [{ comb, tag, id, classes, attrs, pe }]
  const parse = (sel) => {
    const out = []; let cur = { comb: '', classes: [], attrs: [] }, i = 0, any = false;
    const push = (comb) => { out.push(cur); cur = { comb, classes: [], attrs: [] }; any = false; };
    const name = () => { const m = /^(?:\\.|[\w\u00a0-\uffff-])+/.exec(sel.slice(i)); if (!m) return null; i += m[0].length; return m[0].replace(/\\(.)/g, '$1'); };
    const group = () => { let d = 0, s = i; do { if (sel[i] === '(') d++; if (sel[i] === ')') d--; i++; } while (d && i < sel.length); return sel.slice(s + 1, i - 1); };
    while (i < sel.length) {
      const ch = sel[i];
      if (ch === '.') { i++; const n = name(); if (!n) return null; cur.classes.push(n); any = true; }
      else if (ch === '#') { i++; cur.id = name(); any = true; }
      else if (ch === '*') { i++; any = true; }
      else if (ch === '[') { const e = sel.indexOf(']', i); const m = /^\[([\w-]+)(?:[~|^$*]?=["']?([^"'\]]*)["']?)?/.exec(sel.slice(i, e + 1)); if (m) cur.attrs.push([m[1], m[2] ?? '']); i = e + 1; any = true; }
      else if (ch === ':') {
        const el = sel[i + 1] === ':'; i += el ? 2 : 1; const n = name(); const arg = sel[i] === '(' ? group() : null;
        if (el || n === 'before' || n === 'after') { cur.pe = '::' + n; if (!/^(before|after)$/.test(n)) return null; }
        else if (n === 'is' || n === 'where') { const f = parse(arg.split(',')[0].trim()); if (!f || f.length !== 1) return null; cur.tag ??= f[0].tag; cur.classes.push(...f[0].classes); cur.attrs.push(...f[0].attrs); }
        else if (n === 'has') return null;
        any = true;
      }
      else if (/[\s>+~]/.test(ch)) { let c = ' '; while (i < sel.length && /[\s>+~]/.test(sel[i])) { if (/[>+~]/.test(sel[i])) c = sel[i]; i++; } if (i < sel.length && any) push(c); }
      else { const n = name(); if (!n) return null; cur.tag = n; any = true; }
    }
    out.push(cur); return out;
  };

  const stage = document.getElementById('stage');
  const SVG = new Set(['svg', 'path', 'g', 'polygon', 'polyline', 'line', 'circle', 'rect', 'text']);
  const build = (parts) => {
    stage.replaceChildren(); const undo = []; let cur = stage, inSvg = false;
    for (const p of parts) {
      if (p.tag === 'html' || p.tag === 'body') { const r = p.tag === 'html' ? document.documentElement : document.body; for (const c of p.classes) if (!r.classList.contains(c)) { r.classList.add(c); undo.push(() => r.classList.remove(c)); } continue; }
      const svg = SVG.has(p.tag) || inSvg && p.tag !== 'div';
      const e = svg ? document.createElementNS('http://www.w3.org/2000/svg', p.tag || 'g') : document.createElement(p.tag || 'div');
      if (p.tag === 'svg') inSvg = true;
      if (p.id) e.id = p.id;
      if (p.classes.length) e.setAttribute('class', p.classes.join(' '));
      for (const [k, v] of p.attrs) try { e.setAttribute(k, v); } catch (x) { /* odd name */ }
      ((p.comb === '+' || p.comb === '~') && cur !== stage ? cur.parentElement : cur).appendChild(e); cur = e;
    }
    return { el: cur === stage ? null : cur, undo: () => undo.forEach((f) => f()) };
  };

  const HASH = /^_?[A-Za-z0-9_-]{10,11}-$/;
  const steam = [...document.styleSheets].filter((s) => s.ownerNode.dataset.from === 'steam');
  const skin = [...document.styleSheets].filter((s) => s.ownerNode.dataset.from === 'skin');
  const walk = function* (rules) { for (const r of rules) { if (r.selectorText !== undefined) yield r; else if (r.media && !/forced-colors|contrast|print/.test(r.conditionText) || r.constructor.name === 'CSSSupportsRule' || r.constructor.name === 'CSSLayerBlockRule') yield* walk(r.cssRules); } };
  // classes the skin styles itself, by what it sets on them
  const has = { bg: new Set(), fg: new Set() };
  for (const s of skin) for (const r of walk(s.cssRules)) {
    const bg = /background|--bg-color/.test(r.style.cssText), fg = /(^|[\s;])(color|fill|stroke)\s*:/.test(r.style.cssText);
    if (!bg && !fg) continue;
    for (const t of r.selectorText.match(/\.(_?[\w-]+)/g) || []) { if (bg) has.bg.add(t.slice(1)); if (fg) has.fg.add(t.slice(1)); }
  }
  const cold = new Set(), found = []; let tried = 0, odd = 0;
  for (const s of steam) for (const r of walk(s.cssRules)) {
    const st = r.style;
    // cheap look at the declared value first; variables are resolved by the probe itself
    const bgDecl = st.backgroundColor + ' ' + st.backgroundImage + ' ' + st.background, fgDecl = st.color + ' ' + st.fill;
    const wantBg = /url\(/.test(st.backgroundImage) ? false : /var\(/.test(bgDecl) || colours(bgDecl).some(isDark);
    const wantFg = /var\(/.test(fgDecl) || colours(fgDecl).some(isLight) || /white/.test(fgDecl);
    if (!wantBg && !wantFg) continue;
    for (const sel of splitTop(r.selectorText)) {
      if (SKIP.test(sel)) continue;
      const parts = parse(sel); if (!parts) { odd++; continue; }
      const own = parts.flatMap((p) => p.classes).filter((c) => HASH.test(c) || /^[A-Z][A-Za-z_]+$/.test(c));
      if (!own.length) continue;
      const b = build(parts); tried++;
      if (b.el) {
        const pe = parts[parts.length - 1].pe || null, cs = getComputedStyle(b.el, pe);
        const target = [...parts].reverse().find((p) => p.classes.some((c) => !c.startsWith('__')))?.classes.filter((c) => !c.startsWith('__')) || [];
        const state = /\.__(\w+)/.exec(sel)?.[1] || '';
        const add = (kind, value) => { const k = kind + sel; if (cold.has(k)) return; cold.add(k); found.push({ kind, sel, target, state, value, touched: target.some((c) => (kind === 'bg' ? has.bg : has.fg).has(c)) }); };
        if (wantBg && !cs.backgroundImage.includes('url(')) { const c = [...colours(cs.backgroundColor), ...colours(cs.backgroundImage)]; const d = c.find(isDark); if (d) add('bg', cs.backgroundImage !== 'none' && !colours(cs.backgroundColor).some(isDark) ? cs.backgroundImage.slice(0, 90) : cs.backgroundColor); }
        if (wantFg) {
          // light text only matters while nothing dark or strongly coloured is painted behind it
          let onDark = false; for (let n = b.el; n && n !== stage; n = n.parentElement) { const ns = getComputedStyle(n); if (ns.backgroundImage !== 'none' || colours(ns.backgroundColor).some((x) => x[3] > 0.35 && lum(x) < 0.72)) { onDark = true; break; } }
          const c = colours(st.fill && !st.color ? cs.fill : cs.color); if (!onDark && c.some(isLight)) add('fg', st.fill && !st.color ? 'fill ' + cs.fill : cs.color);
        }
      }
      b.undo();
    }
  }
  function splitTop(s) { const o = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { o.push(s.slice(a, i).trim()); a = i + 1; } } o.push(s.slice(a).trim()); return o; }
  stage.replaceChildren();
  return { tried, odd, found };
})();
