// Find the parts of Steam the skin does not reach, including ones that rarely show up.
//
//   node cssprobe.mjs            backgrounds that stay dark with the skin on
//   node cssprobe.mjs text       text and icons that stay light with nothing dark behind them
//   node cssprobe.mjs all        both
//   options: --seen              only elements that "crawl.mjs" has met on screen (fix these first)
//            --unseen            only elements it has not met
//            --touched           also list elements the skin does style, but whose rule did not match here
//                                (it is usually tied to a page the probe does not build, so mostly noise)
//
// Loads Steam's CSS and the skin's CSS into a headless Edge / Chrome (Steam itself is not needed),
// builds the elements every dark or light Steam rule asks for and reads the colours they end up with.
// Big Picture, Steam Deck and VR rules are left out. Names come from names.json, which kept Steam's
// readable class names from the last build that still had them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const SKIN = path.dirname(TOOLS);
const STEAM_CSS = path.join(SKIN, '..', '..', 'css');
const OUT = path.join(TOOLS, 'out');
const args = process.argv.slice(2);
const want = args.find((a) => !a.startsWith('--')) || 'bg';
const opt = (n) => args.includes('--' + n);

const browser = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
  .flatMap((d) => [path.join(d, 'Microsoft/Edge/Application/msedge.exe'), path.join(d, 'Google/Chrome/Application/chrome.exe')])
  .find((p) => fs.existsSync(p));
if (!browser) { console.error('Needs Microsoft Edge or Google Chrome.'); process.exit(1); }

const states = (css) => css.replace(/:(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, (_, s) => '.__' + s.replace('-', ''));
const inline = (file, done = new Set()) => {
  file = path.resolve(file);
  if (done.has(file)) return '';
  done.add(file);
  return fs.readFileSync(file, 'utf8').replace(/@import\s+url\(["']?([^"')]+)["']?\)\s*;/g, (_, u) => inline(path.join(path.dirname(file), u), done));
};
const steam = fs.readdirSync(STEAM_CSS).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(STEAM_CSS, f), 'utf8'));
const done = new Set();
const skin = ['css/steam.css', 'css/friends.custom.css', 'css/menus.css', 'libraryroot.custom.css'].map((f) => inline(path.join(SKIN, f), done));
const SKIP = /Gamepad|BasicUI|BigPicture|SteamDeck|SteamOS|\bVR\b|QuickAccess|virtualkeyboard|gpfocus|Focusable[.:]|KeyboardOnly/i;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miku-probe-'));
const esc = (s) => s.replace(/<\/style/gi, '<\\/style');
const html = `<!doctype html><html class="client_chat_frame"><meta charset="utf-8">
${steam.map((c) => `<style data-from="steam">${esc(states(c))}</style>`).join('\n')}
${skin.map((c) => `<style data-from="skin">${esc(states(c))}</style>`).join('\n')}
<body class="DesktopUI"><div id="stage"></div><pre id="out" style="display:none"></pre>
<script>const SKIP = ${SKIP};
const r = ${fs.readFileSync(path.join(TOOLS, 'page', 'probe.js'), 'utf8').trim().replace(/;$/, '')};
document.querySelectorAll('style').forEach((s) => s.remove());
document.getElementById('out').textContent = 'PROBE' + btoa(unescape(encodeURIComponent(JSON.stringify(r)))) + 'END';</script></body></html>`;
const page = path.join(dir, 'probe.html');
fs.writeFileSync(page, html);
const run = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(dir, 'profile')}`, '--timeout=60000', '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 90000 });
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser may still hold its profile */ }
const m = /PROBE([\w+/=]+)END/.exec(run.stdout || '');
if (!m) { console.error('The headless browser gave no result.', (run.stderr || '').slice(0, 400)); process.exit(1); }
const res = JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));

const names = JSON.parse(fs.readFileSync(path.join(TOOLS, 'names.json'), 'utf8'));
const seen = new Set();
for (const f of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) if (/^crawl-.*\.json$/.test(f)) JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')).classes.forEach((c) => seen.add(c));
const full = (h) => names[h] || h;
const short = (h) => full(h).replace(/^.*?\./, '');
const pretty = (s) => s.replace(/\.(_?[A-Za-z0-9_-]{10,11}-)(?![\w-])/g, (_, h) => '.' + short(h)).replace(/\.__(\w+)/g, ':$1');

const groups = new Map();
let shown = 0;
for (const f of res.found) {
  if (want !== 'all' && (want === 'text' ? 'fg' : 'bg') !== f.kind) continue;
  if (f.touched && !opt('touched')) continue;
  const all = (f.sel.match(/\.(_?[A-Za-z0-9_-]{10,11}-)(?![\w-])/g) || []).map((c) => c.slice(1));
  f.seen = all.length > 0 && all.every((c) => seen.has(c));
  if (opt('seen') && !f.seen || opt('unseen') && f.seen) continue;
  const hash = f.target.find((c) => names[c]) || f.target[0];
  const mod = names[hash] ? full(hash).split('.')[0] : 'no name';
  if (!groups.has(mod)) groups.set(mod, []);
  groups.get(mod).push(f); shown++;
}
const lines = [`${res.tried} dark / light selectors built, ${res.odd} too unusual to build; ${shown} left over in ${groups.size} Steam modules`];
for (const [mod, list] of [...groups].sort((a, b) => b[1].filter((f) => f.seen).length - a[1].filter((f) => f.seen).length || b[1].length - a[1].length)) {
  lines.push(`\n[${mod}] ${list.length} rules, ${list.filter((f) => f.seen).length} on elements seen on screen`);
  for (const f of list) lines.push(`  ${f.seen ? '*' : ' '} ${f.kind === 'bg' ? 'dark ' : 'light'} ${f.value.padEnd(24)} ${pretty(f.sel)}    {${f.target.join('.')}}`);
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `cssprobe-${want}.txt`), lines.join('\n') + '\n');
console.log(lines.slice(0, 160).join('\n'));
if (lines.length > 160) console.log(`... ${lines.length - 160} more lines in out/cssprobe-${want}.txt`);
