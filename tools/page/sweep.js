// Readability sweep that only reads the DOM (no screenshot), so it also works on hidden windows.
// Returns { dark: [...], text: [...], blue: [...], icon: [...] }:
//   dark  elements that paint a dark background themselves (not images / artwork)
//   text  text whose contrast with the background it actually sits on is below 3:1;
//         that background is worked out by blending the ancestors' background colours over
//         the skin's light base. "art": true means artwork (a background-image) is behind it,
//         so the real backdrop may differ.
//   blue  Steam's own accent blue (#1a9fff, #225dce ...) left on a background, a gradient, text or an icon,
//         ::before and ::after included
//   icon  icons (inline SVG) that nearly vanish: contrast below 1.6:1 with what is behind them
(() => {
  // hidden windows don't run animation frames, so a running transition would freeze on its start value
  const noAnim = document.createElement('style');
  noAnim.textContent = '*, *::before, *::after { transition: none !important; }';
  document.head.appendChild(noAnim);
  const BASE = [238, 246, 248];
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const lumSimple = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const SKIP = new Set(['IMG', 'VIDEO', 'CANVAS', 'svg', 'path', 'IFRAME', 'image', 'SCRIPT', 'STYLE']);
  const shown = (e) => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false; } return true; };
  const chain = (e) => { const out = []; for (let n = e; n && n.nodeType === 1 && out.length < 4; n = n.parentElement) { const c = typeof n.className === 'string' ? n.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.') : ''; out.push(n.tagName.toLowerCase() + (c ? '.' + c : '')); } return out; };
  const isBlue = (c) => { if (!c || c[3] < 0.35) return false; const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx !== b || mx < 110 || (mx - mn) / mx < 0.5) return false; const h = 240 + 60 * (r - g) / (mx - mn); return h > 196 && h < 232; };
  // what is behind an element: its ancestors' colours blended over the light base
  const backdrop = (e) => {
    let op = 1, art = false;
    const layers = [];
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const ncs = getComputedStyle(n);
      op *= parseFloat(ncs.opacity);
      // artwork covers whatever colour is painted under it: assume the light art tone there
      if (ncs.backgroundImage.includes('url(')) { art = true; break; }
      const b = parse(ncs.backgroundColor);
      if (b && b[3] > 0) { layers.push(b); if (b[3] >= 0.98) break; }
      if (ncs.backgroundImage.includes('gradient')) { const g = [...ncs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0])).filter(Boolean); const wa = g.reduce((s, c) => s + c[3], 0); if (g.length && wa > 0) { const avg = [0, 1, 2].map((i) => g.reduce((s, c) => s + c[i] * c[3], 0) / wa); avg.push(wa / g.length); layers.push(avg); if (avg[3] >= 0.98) break; } }
    }
    let bg = BASE;
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return { op, art, bg };
  };
  const dark = [], text = [], blue = [], icon = [], seenI = new Set(), seenD = new Set(), seenT = new Set(), seenB = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (SKIP.has(e.tagName)) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(e);
    // --- Steam blue
    if (e.tagName !== 'svg' && !e.closest('svg')) {
      const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
      const icon = e.querySelector(':scope > svg'), ics = icon && getComputedStyle(icon);
      const what = isBlue(parse(cs.backgroundColor)) && 'background ' + cs.backgroundColor
        || !cs.backgroundImage.includes('url(') && [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].some((m) => isBlue(parse(m[0]))) && 'gradient ' + cs.backgroundImage.slice(0, 80)
        || hasText && isBlue(parse(cs.color)) && 'text ' + cs.color
        || ics && (isBlue(parse(ics.fill)) || isBlue(parse(ics.color)) && ics.fill === ics.color) && 'icon ' + ics.fill;
      if (what && shown(e)) { const key = chain(e).slice(0, 2).join('<'); if (!seenB.has(key)) { seenB.add(key); blue.push({ what, chain: chain(e), t: (e.innerText || '').trim().slice(0, 40) }); } }
    }
    // --- the same blue in ::before / ::after (slider tracks fill themselves that way)
    for (const ps of ['::before', '::after']) {
      const p = getComputedStyle(e, ps);
      if (p.content === 'none' || p.content === 'normal' || p.display === 'none' || p.visibility === 'hidden' || parseFloat(p.opacity) < 0.3 || !(parseFloat(p.width) >= 2 && parseFloat(p.height) >= 2)) continue;
      const what = isBlue(parse(p.backgroundColor)) && 'background ' + p.backgroundColor
        || !p.backgroundImage.includes('url(') && [...p.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].some((m) => isBlue(parse(m[0]))) && 'gradient ' + p.backgroundImage.slice(0, 80);
      const key = chain(e).slice(0, 2).join('<') + ps;
      if (what && !seenB.has(key) && shown(e)) { seenB.add(key); blue.push({ what: ps + ' ' + what, chain: chain(e), t: '' }); }
    }
    // --- dark backgrounds
    if (r.width >= 24 && r.height >= 12 && !cs.backgroundImage.includes('url(')) {
      const bc = parse(cs.backgroundColor);
      const sat = (c) => (Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2])) / 255;
      const darkCol = (c) => c && c[3] >= 0.35 && (lumSimple(c) < 0.18 || (lumSimple(c) < 0.35 && sat(c) < 0.25));
      let isDark = darkCol(bc);
      if (!isDark && cs.backgroundImage.includes('gradient')) isDark = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].some((m) => darkCol(parse(m[0])));
      if (isDark && shown(e)) {
        const key = chain(e).slice(0, 2).join('<');
        if (!seenD.has(key)) { seenD.add(key); dark.push({ chain: chain(e), bg: cs.backgroundColor, bi: cs.backgroundImage.slice(0, 80), w: Math.round(r.width), h: Math.round(r.height), t: (e.innerText || '').trim().slice(0, 40) }); }
      }
    }
    // --- low-contrast text (elements with their own text)
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim().length > 0);
    if (!own) continue;
    const fg = parse(cs.color);
    if (!fg) continue;
    const { op, art, bg } = backdrop(e);
    if (op < 0.05 || !shown(e)) continue;
    const eff = over([fg[0], fg[1], fg[2], fg[3] * op], bg);
    const cr = ratio(eff, bg);
    if (cr < 3) {
      const key = chain(e).slice(0, 2).join('<') + '|' + cs.color;
      if (!seenT.has(key)) { seenT.add(key); text.push({ cr: Math.round(cr * 100) / 100, t: e.textContent.trim().slice(0, 40), color: cs.color, bg: 'rgb(' + bg.map(Math.round).join(',') + ')', art, chain: chain(e) }); }
    }
  }
  // --- icons that vanish into their background
  for (const e of document.querySelectorAll('svg')) {
    const r = e.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.width > 120 || !e.parentElement || e.closest('[disabled], .Disabled') || e.parentElement.closest('svg')) continue;
    const { op, art, bg } = backdrop(e.parentElement);
    if (op < 0.3 || !shown(e)) continue;
    let best = 0, color = '';
    for (const s of e.querySelectorAll('path, polygon, polyline, rect, circle, ellipse, line, text')) {
      const cs = getComputedStyle(s), q = s.getBoundingClientRect();
      if (s.closest('defs, clipPath, mask') || !(q.width || q.height) || cs.display === 'none' || cs.visibility === 'hidden') continue;
      for (const [v, o] of [[cs.fill, cs.fillOpacity], [cs.stroke, cs.strokeOpacity]]) {
        if (v.startsWith('url(')) { best = 99; continue; }
        const p = parse(v);
        if (!p) continue;
        const cr = ratio(over([p[0], p[1], p[2], p[3] * o * cs.opacity * op], bg), bg);
        if (cr > best) { best = cr; color = v; }
      }
    }
    if (best && best < 1.6) {
      const key = chain(e.parentElement).slice(0, 2).join('<') + color;
      if (!seenI.has(key)) { seenI.add(key); icon.push({ cr: Math.round(best * 100) / 100, color, bg: 'rgb(' + bg.map(Math.round).join(',') + ')', art, w: Math.round(r.width), t: (e.getAttribute('class') || '').slice(0, 60), chain: chain(e.parentElement) }); }
    }
  }
  noAnim.remove();
  text.sort((a, b) => a.cr - b.cr);
  return JSON.stringify({ title: document.title, dark, text, blue, icon });
})();
