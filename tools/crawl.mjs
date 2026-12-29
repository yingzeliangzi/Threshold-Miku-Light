// Walk through Steam's own pages and run the readability sweep (page/sweep.js) on each one.
//
//   node crawl.mjs main       library, collections, game pages, achievements, downloads
//   node crawl.mjs props      every page of a game's Properties window, for a few kinds of games
//   node crawl.mjs settings   every page of Settings
//   node crawl.mjs windows    friends list, recordings & screenshots, a few dialogs, and every menu
//
// Groups use different windows, so they can run at the same time. It only navigates (router history,
// steam://open/..., the page list of a dialog) and never presses an action button; the main window
// goes back to the page it was on. Results: out/crawl-<group>.json, with every hashed class that was
// on screen, for "cssprobe.mjs --seen". What only shows in rare states (an event you can set a reminder
// for, an error) is not reached this way: that is what cssprobe.mjs is for.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.CDP_PORT || '8080';
const group = process.argv[2] || 'main';
const only = process.argv[3] && new RegExp(process.argv[3]);
const sweep = fs.readFileSync(path.join(TOOLS, 'page', 'sweep.js'), 'utf8').trim().replace(/;$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = async () => (await fetch(`http://localhost:${PORT}/json/list`)).json();

async function attach(t) {
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => Promise.race([
    new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }),
    sleep(15000).then(() => ({ timeout: true }))]);
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.timeout) return undefined;
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
    return r.result?.result?.value;
  };
  return { ev, send, close: () => ws.close(), title: t.title };
}
const find = async (test, ms = 5000) => {
  for (const t0 = Date.now(); ;) {
    const t = (await targets()).find(test);
    if (t) return attach(t);
    if (Date.now() - t0 > ms) return null;
    await sleep(150);
  }
};

// Looked at and meant to be the way they are; not reported again.
const KNOWN = new RegExp([
  'LuRRUrZ3xM4-', 'wKfbYb0vfPk-', // shine over the small game icon and over DLC art
  'lldhB0E1rN8-', 'b-BH1oyJBVA-', // backing behind screenshots until they load
  'Onrm2rfeS-I-', 'zm8YQU0WSbk-', 'cbeveVxa3i0-', 'CTqj-H20fCs-', // red / blue thumbs of a review
  'yjeN-68tIxU-', 'avatarStatus', 'ChatRoomGroupAvatar', 'FriendInGameIcon_NA', // avatar frames and placeholders
  'rALHh8gNXzk-', '-oIKqTeuyo8-', 'FlcSIYONWGQ-', // "zzz", nickname star, quote mark: small marks in their own colour
  'jOrR968-SXs-', 'cEhrtIM4JnM-', '^text$', // white on a coloured strip, or the game's name over its art
  'MIRPCLiqTN4-', '_6ro9yCwxPkY-', // a game that is updating: the skin's own --miku-blue-ink
  '_1EZbnXS-4hI-', // the cloud on uploaded screenshots: white, with a dark edge
  'SeIG9dGai4g-', // storage settings: the colour that stands for games in the drive chart
  'DialogButton\\._DialogLayout\\.Primary', // white on the teal button, fainter while it is disabled
].join('|'));
const fresh = (list) => list.filter((x) => !KNOWN.test(x.chain[0]) && !(x.chain[0] === 'span' && /_6ro9yCwxPkY-/.test(x.chain[1])));

const results = [];
const classes = new Set();
async function scan(win, name) {
  if (only && !only.test(name)) return;
  const raw = await win.ev(sweep);
  const seen = JSON.parse((await win.ev(`JSON.stringify([...new Set([...document.querySelectorAll('[class]')].flatMap(e => [...e.classList]))])`)) || '[]');
  seen.forEach((c) => classes.add(c));
  const r = raw ? JSON.parse(raw) : { dark: [], text: [], blue: [], icon: [], failed: true };
  for (const k of ['dark', 'text', 'blue', 'icon']) r[k] = fresh(r[k]);
  r.icon = r.icon.filter((x) => !KNOWN.test(x.chain[1]));
  const where = await win.ev(`(() => { const t = [...document.querySelectorAll('body *')].filter(e => !e.childElementCount && e.textContent.trim()).length; return t; })()`);
  results.push({ name, texts: where, dark: r.dark, text: r.text, blue: r.blue, icon: r.icon, failed: r.failed });
  console.log(`${String(r.dark.length).padStart(3)} dark ${String(r.text.length).padStart(3)} faint ${String(r.blue.length).padStart(3)} blue ${String(r.icon.length).padStart(3)} icon  ${String(where).padStart(4)} texts  ${name}`);
}

const shared = await find((t) => t.title === 'SharedJSContext');
const url = (u) => shared.ev(`SteamClient.URL.ExecuteSteamURL(${JSON.stringify(u)}), 1`);

// a few games that show different things: installed, not installed, tool, soundtrack, non-Steam ...
const pick = JSON.parse(await shared.ev(`(() => {
  const all = [...appStore.allApps], out = {};
  const inst = (a) => a.installed ?? a.local_per_client_data?.installed;
  const first = (k, f) => { const a = all.find(f); if (a) out[k] = a.appid; };
  const played = all.filter(a => a.app_type === 1).sort((a, b) => b.minutes_playtime_forever - a.minutes_playtime_forever);
  out.mostPlayed = played[0]?.appid;
  const ni = played.find(a => !inst(a)); if (ni) out.notInstalled = ni.appid;
  const never = played.filter(a => !inst(a) && !a.minutes_playtime_forever)[0]; if (never) out.neverPlayed = never.appid;
  first('tool', a => a.app_type === 4);
  first('software', a => a.app_type === 2);
  first('soundtrack', a => a.app_type === 8192);
  first('demo', a => a.app_type === 8);
  first('nonSteam', a => a.app_type === 1073741824);
  return JSON.stringify(out);
})()`));

if (group === 'main') {
  const win = await find((t) => t.title === 'Steam');
  const nav = (p, state) => shared.ev(`(MainWindowBrowserManager.m_history.push(${JSON.stringify(p)}, ${JSON.stringify(state ?? {})}), 1)`);
  const back = await shared.ev('JSON.stringify(MainWindowBrowserManager.m_lastLocation)');
  // load whatever the page only renders once it is scrolled to
  const scroll = () => win.ev(`(async () => {
    const s = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 200 && e.clientWidth > 500 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    for (const e of s) for (let i = 0; i < 6; i++) { e.scrollTop += e.clientHeight * 0.9; await new Promise(r => setTimeout(r, 120)); }
    for (const e of s) e.scrollTop = 0;
  })()`);
  const friend = await shared.ev(`String(g_FriendsUIApp?.FriendStore?.all_friends?.[0]?.accountid ?? '')`);
  const cols = JSON.parse(await shared.ev(`JSON.stringify([...(collectionStore?.userCollections ?? [])].map(c => c.id).slice(0, 2))`));
  const pages = [['library home', '/library/home'], ['collections', '/library/collections'],
    ...cols.map((c, i) => [`collection ${i + 1}`, `/library/collection/${encodeURIComponent(c)}`]),
    ...Object.entries(pick).map(([k, id]) => [`game page: ${k} ${id}`, `/library/app/${id}`]),
    ...['my/individual', 'my/global', ...(friend ? [`friend/${friend}/individual`] : [])].map((s) => [`achievements ${s.replace(friend, '…')}`, `/library/app/${pick.mostPlayed}/achievements/${s}`]),
    ['downloads', '/library/downloads']];
  try {
    for (const [name, p] of pages) {
      if (only && !only.test(name)) continue;
      await nav(p);
      await sleep(900);
      await scroll();
      await sleep(150);
      await scan(win, name);
    }
  } finally {
    const b = JSON.parse(back || 'null');
    if (b) await nav(b.pathname, b.state);
  }
} else if (group === 'props' || group === 'settings') {
  const visit = async (win, label) => {
    // the page list is the narrow column on the left; click through its entries
    const items = `[...document.querySelectorAll('body *')].filter(e => !e.childElementCount && e.textContent.trim() && e.getBoundingClientRect().right < 260 && e.getBoundingClientRect().height < 40 && e.getBoundingClientRect().height > 8 && e.closest('[class*="PageListItem"], .n8N1f1C9n9A-, [role=button], .Focusable, div[class]'))`;
    const names = JSON.parse(await win.ev(`JSON.stringify([...new Set(${items}.map(e => e.textContent.trim()))])`)).slice(1);
    for (const n of names) {
      if (only && !only.test(`${label}: ${n}`)) continue;
      await win.ev(`(() => { const e = ${items}.find(e => e.textContent.trim() === ${JSON.stringify(n)}); e?.click(); return !!e; })()`);
      await sleep(650);
      await scan(win, `${label}: ${n}`);
    }
  };
  const close = (win) => win.ev(`(SteamClient.Window.Close(), 1)`).catch(() => 0);
  if (group === 'settings') {
    const before = new Set((await targets()).map((t) => t.id));
    await url('steam://open/settings');
    const win = await find((t) => !before.has(t.id) && t.url.startsWith('about:blank') && !/Menu|Supernav/.test(t.title) && t.title);
    await sleep(1200);
    await visit(win, 'settings');
    await close(win);
  } else {
    for (const [k, id] of Object.entries(pick)) {
      const before = new Set((await targets()).map((t) => t.id));
      await shared.ev(`(SteamClient.Apps.OpenAppSettingsDialog(${id}, 'general'), 1)`);
      const win = await find((t) => !before.has(t.id) && t.url.startsWith('about:blank') && !/Menu|Supernav/.test(t.title) && t.title, 3500);
      if (!win) { console.log(`     no Properties window for ${k} ${id}`); continue; }
      await sleep(900);
      await visit(win, `properties ${k}`);
      await close(win);
      await sleep(250);
    }
  }
} else if (group === 'windows') {
  for (const t of (await targets()).filter((t) => /Menu$|Supernav$/.test(t.title))) {
    const w = await attach(t); await scan(w, t.title); w.close();
  }
  for (const [name, u] of [['friends list', 'steam://open/friends'], ['recordings & screenshots', 'steam://open/screenshots'],
    ['add a non-Steam game', 'steam://open/addnonsteamgame'], ['system information', 'steam://open/systeminfo']]) {
    const before = new Set((await targets()).map((t) => t.id));
    await url(u);
    const win = await find((t) => !before.has(t.id) && t.url.startsWith('about:blank') && t.title && !/Menu|Supernav/.test(t.title), 4000);
    if (!win) { console.log(`     ${name}: already open or no window`); continue; }
    // the loader adds the skin a moment after the window opens
    for (let i = 0; i < 15 && !(await win.ev(`[...document.querySelectorAll('link[rel=stylesheet]')].some((l) => /skins|themes/.test(l.href) && l.sheet)`)); i++) await sleep(200);
    await sleep(1500);
    await scan(win, name);
    if (process.env.SHOTS) { const s = await win.send('Page.captureScreenshot', { format: 'png' }); if (s.result?.data) fs.writeFileSync(path.join(process.env.SHOTS, `${name.replace(/\W+/g, '-')}.png`), Buffer.from(s.result.data, 'base64')); }
    await win.ev('(SteamClient.Window.Close(), 1)').catch(() => 0);
  }
}

fs.mkdirSync(path.join(TOOLS, 'out'), { recursive: true });
fs.writeFileSync(path.join(TOOLS, 'out', `crawl-${group}.json`), JSON.stringify({ group, results, classes: [...classes].sort() }, null, 1));
const bad = results.filter((r) => r.dark.length || r.text.length || r.blue.length || r.icon.length);
console.log(`\n${results.length} pages, ${bad.length} with findings, ${classes.size} classes seen -> out/crawl-${group}.json`);
process.exit(0);
