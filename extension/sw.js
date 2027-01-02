// Registry, settings and script injection: the counterpart of `spicetify apply`.
// Spicetube's own items live in the online store. Installing one downloads it into chrome.storage, removing it deletes it.
// Files in custom/ are added from Terminal (listed in index.json, written by the CLI). Items added inside YouTube Music also live in chrome.storage.
importScripts("parse.js");
const STORE = "https://spicetube-14a0a5-store.storage.googleapis.com/"; // where `spicetube publish` puts things
const HOSTS = ["raw.githubusercontent.com", "gist.githubusercontent.com", "cdn.jsdelivr.net"];
const MAX_SIZE = 2 * 1024 * 1024;
const TYPES = { js: "extension", mjs: "extension", css: "snippet", ini: "theme" };
const BASE_COLORS = {
  text: "ffffff", subtext: "aaaaaa", main: "030303", sidebar: "030303", player: "212121", card: "282828",
  shadow: "000000", "selected-row": "ffffff", button: "ff0033", "button-active": "ff4e45",
  "button-disabled": "535353", "tab-active": "333333", notification: "333333", "notification-error": "e22134", misc: "bfbfbf",
};

const DAY = 24 * 60 * 60 * 1000;
const load = async () => ({ enabled: {}, theme: "", scheme: "", added: [], updates: [], files: {}, catalog: { at: 0, items: [] }, account: "", accounts: {}, ...(await chrome.storage.local.get(["enabled", "theme", "scheme", "added", "updates", "files", "catalog", "account", "accounts"])) });

const readFile = async (path) => {
  const r = await fetch(chrome.runtime.getURL(path)).catch(() => null);
  return r?.ok ? r.text() : null;
};

// ---- The store: catalog.json lists every item with the name and SHA-256 of its file. files = what is installed: { id: { code, hash } }
// Ids start with "bundled/", from when these files came with Spicetube, so settings and backups made then still work.
const inStore = (id) => String(id).startsWith("bundled/");
const HOUR = 60 * 60 * 1000;
async function fetchCatalog() {
  const r = await fetch(`${STORE}catalog.json`, { credentials: "omit", cache: "no-cache", signal: AbortSignal.timeout(10000) }).catch(() => null);
  const { items, version } = (r?.ok && (await r.json().catch(() => null))) || {};
  if (!Array.isArray(items)) throw Error("Couldn't reach the Spicetube store. Check your connection and try again.");
  const catalog = { at: Date.now(), version: /^\d+(\.\d+)+$/.test(version) ? version : "", items: items.filter((i) => inStore(i.id) && /^[\w.-]+$/.test(i.path) && /^[0-9a-f]{64}$/.test(i.hash)) };
  await chrome.storage.local.set({ catalog });
  return catalog;
}
async function fetchItem(entry) {
  const r = await fetch(`${STORE}files/${entry.path}`, { credentials: "omit", signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) throw Error(`Couldn't download ${entry.name}. Check your connection and try again.`);
  const code = await r.text();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hash !== entry.hash) throw Error(`${entry.name} didn't download correctly, so it wasn't installed. Try again.`);
  return { code, hash };
}
// Files that came with this copy: custom/, and in the app from install/ also bundled/, a copy of the store that runs without Allow User Scripts
const packaged = async () => JSON.parse((await readFile("index.json")) || "[]");
// Built in, so the store's copy of them stays hidden. Two copies would get in each other's way.
const builtIn = async () => new Set(["spotifyImport.js", ...(await packaged()).map((path) => path.split("/").pop())]);
// Part of Spicetube: always on, without a switch
const ALWAYS = ["custom/phoneSync.js", "custom/shufflePlus.js"];
// Makes sure these store items are on this computer
async function ensure(ids, state) {
  const own = await builtIn(), need = ids.filter((id) => inStore(id) && !state.files[id] && !own.has(id.split("/").pop()));
  if (!need.length) return;
  if (!need.every((id) => state.catalog.items.some((c) => c.id === id))) state.catalog = await fetchCatalog();
  const got = await Promise.all(need.map(async (id) => { const entry = state.catalog.items.find((c) => c.id === id); return entry && [id, await fetchItem(entry)]; }));
  if (need.length === 1 && !got[0]) throw Error("This item is no longer in the store.");
  Object.assign(state.files, Object.fromEntries(got.filter(Boolean)));
  await chrome.storage.local.set({ files: state.files });
}
// The version of a newer Spicetube, or "". Browsers update copies from their own store (those have an update_url) by themselves.
const newer = ({ catalog: { version } }) => {
  const own = chrome.runtime.getManifest();
  return version && !own.update_url && version.localeCompare(own.version, "en", { numeric: true }) > 0 ? version : "";
};
const storeUpdates = (state) => state.catalog.items.filter((c) => state.files[c.id] && state.files[c.id].hash !== c.hash).map((c) => c.id);

async function items(state) {
  const files = await Promise.all((await packaged()).map(async (path) => {
    const code = await readFile(path);
    if (code === null) return null;
    const file = path.split("/").pop();
    return { id: path, file, path, code, source: inStore(path) ? "store" : "cli" };
  }));
  const added = state.added.map((a) => ({ id: `app:${a.file}`, file: a.file, code: a.code, source: "app", url: a.url, meta: a.meta }));
  const listed = new Map(state.catalog.items.map((c) => [c.id, c]));
  const own = await builtIn();
  const store = [...new Set([...listed.keys(), ...Object.keys(state.files)])].filter((id) => !own.has(id.split("/").pop())).sort().map((id) => {
    const code = state.files[id]?.code, file = id.split("/").pop();
    if (code !== undefined) return { id, file, code, source: "store" };
    const { name, description, author, type, schemes, full } = listed.get(id);
    return { listing: { id, file, source: "store", name, description, author, type, ...(type === "theme" && { schemes, full }), enabled: false, installed: false } };
  });
  return [...store, ...files.filter(Boolean), ...added].map(({ meta, listing, ...i }) => {
    if (listing) return listing;
    const info = { ...parseMeta(i.code, i.file), ...meta }, css = i.file.endsWith(".css"); // meta: what the Community tab said about it
    const type = css && info.type === "theme" ? "theme" : TYPES[i.file.split(".").pop()];
    // state.enabled[id]: true = on, false = installed but off, null = removed. Unset: installed and on, except store items that came along.
    const always = ALWAYS.includes(i.id), on = always || (i.id in state.enabled ? state.enabled[i.id] : i.path && inStore(i.id) ? null : true);
    const active = type === "theme" ? state.theme === i.id : on === true;
    return {
      ...i, ...info, type,
      ...(type === "theme" && { schemes: css ? cssSchemes(i.code) : parseIni(i.code), full: css }),
      enabled: active, installed: active || on !== null, always,
    };
  });
}

// ---- Accounts. What is installed is shared. Each YouTube Music account has its own theme, and its own choice of what is on:
// accounts = { account: { theme, scheme, on: [ids] } }. enabled, theme and scheme are those of the account used last.
// Files from Terminal are shared too: the ad blocker among them has to start before the page knows whose it is.
async function switchTo(account, state) {
  const all = await items(state), own = all.filter((i) => i.type !== "theme" && i.installed && i.source !== "cli"), { accounts } = state, mine = accounts[account];
  if (state.account) accounts[state.account] = { theme: state.theme, scheme: state.scheme, on: own.filter((i) => i.enabled).map((i) => i.id) };
  if (mine) { // a new account starts with what is there now
    for (const i of own) state.enabled[i.id] = mine.on.includes(i.id);
    if (state.theme) state.enabled[state.theme] = true; // stays installed
    const there = all.some((i) => i.id === mine.theme);
    Object.assign(state, { theme: there ? mine.theme : "", scheme: there ? mine.scheme : "" });
  }
  state.account = account;
  await chrome.storage.local.set({ account, accounts, enabled: state.enabled, theme: state.theme, scheme: state.scheme });
}

// ---- Readable colors. Spicetify themes are made for Spotify's layout, so a scheme's text can end up on a background it was never meant for.
// Colors that can be read stay exactly as the theme has them. The others move towards black or white, only as far as needed.
const channels = (c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = channels(a), y = channels(b); return x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const light = (c) => channels(c).reduce((sum, v, i) => sum + ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function readable(color, bg, least) {
  const end = contrast("ffffff", bg) >= contrast("000000", bg) ? "ffffff" : "000000";
  for (let t = 0; t < 1; t += 0.05) { const c = mix(color, end, t); if (contrast(c, bg) >= least) return c; }
  return end;
}
// The colors for whatever sits on one background
function colorsOn(bg, c) {
  // Text that has to change changes clearly, so titles don't end up fainter than the small text under them
  const text = contrast(c.text, bg) >= 4.5 ? c.text : readable(c.text, bg, 9), button = readable(c.button, bg, 2.5);
  return {
    text, button,
    subtext: contrast(c.subtext, bg) >= 4 ? c.subtext : readable(mix(text, bg, 0.3), bg, 4),
    "tab-active": contrast(c["tab-active"], text) >= 4.5 ? c["tab-active"] : readable(mix(bg, text, 0.15), text, 4.5),
    "on-text": bg, "on-button": contrast(c.main, button) >= 3 ? c.main : readable(c.main, button, 4.5),
  };
}
const CORNER = "ytmusic-nav-bar:not([guide-collapsed]) #left-content"; // the logo and menu button, above the open sidebar
const SIDEBAR = `#guide-wrapper,#mini-guide,ytmusic-guide-renderer,${CORNER}`, PLAYER = "ytmusic-player-bar,ytmusic-miniplayer";
const CARD = "ytmusic-search-box,tp-yt-paper-listbox,ytmusic-menu-popup-renderer,tp-yt-paper-dialog,.spicetube-menu,.spicetube-flame,.spicetube-modal,.lyr:not(.full),.qs-box,.spb-pct,.spv-pct,html.spicetube-fold .spicetube-playbar";

function themeCSS(colors) {
  const c = { ...colors };
  if (c.main) { // what a scheme leaves out follows from what it has, because the usual dark colors would clash with a light theme
    c.text = readable(c.text || BASE_COLORS.text, c.main, 4.5);
    c.sidebar ??= c.main;
    c.card ??= c["main-elevated"] || mix(c.main, c.text, 0.12);
    c.player ??= c["main-elevated"] || mix(c.main, c.text, 0.08);
    c["tab-active"] ??= c.highlight || mix(c.main, c.text, 0.16);
    c.notification ??= c.card;
  }
  const merged = { ...BASE_COLORS, ...c };
  merged["main-elevated"] ??= merged.card;
  merged.highlight ??= merged["tab-active"];
  merged["highlight-elevated"] ??= merged["tab-active"];
  const vars = (list) => Object.entries(list).map(([k, v]) => `--spice-${k}:#${v};--spice-rgb-${k}:${channels(v)};`).join("");
  const on = (where, bg) => `${where}{${vars(colorsOn(bg, merged))}}\n`;
  // Dynamic Colors brings its own readable set. Glass shows the main color behind the sidebar and the player bar.
  return `:root{${vars({ ...merged, ...colorsOn(merged.main, merged) })}}\n`
    + on(`html:not(.spicetube-dynamic,.spicetube-glass) :is(${SIDEBAR})`, merged.sidebar)
    + on(`html:not(.spicetube-dynamic,.spicetube-glass) :is(${PLAYER})`, merged.player)
    + on(`html:not(.spicetube-dynamic) :is(${CARD})`, merged.card)
    + (light(merged.main) > 0.18 ? "html:not(.spicetube-dynamic) ytmusic-logo img{filter:invert(1) hue-rotate(180deg)}\n" : "") // the word "Music" is white; the red stays red
    + (light(merged.main) > 0.18 !== light(merged.sidebar) > 0.18 ? `html:not(.spicetube-dynamic,.spicetube-glass) ${CORNER} ytmusic-logo img{filter:${light(merged.sidebar) > 0.18 ? "invert(1) hue-rotate(180deg)" : "none"}}\n` : "")
    + on("html:not(.spicetube-dynamic) .spicetube-toast", merged.notification)
    + on("html .spicetube-toast.error", merged["notification-error"])
    + on(`:is(.fad,.spb-stage,.lyr-page),html.spb-fs :is(${PLAYER})`, "111111"); // always on a dark picture
}

async function buildCSS(state, all) {
  const theme = all.find((i) => i.type === "theme" && i.enabled);
  // Full themes made for YouTube Music bring their own colors. "palette" tells Spicetube's own pages about them, "fix" repairs what doesn't fit the current layout.
  const known = theme?.full && theme.url && JSON.parse((await readFile("community.json")) || "[]").find((c) => c.url === theme.url);
  let css = themeCSS(theme && (theme.schemes[state.scheme] || Object.values(theme.schemes)[0] || known?.palette));
  if (theme && Object.keys(theme.schemes).length) css += (await readFile("theme-map.css")).replace("/*surfaces*/", `, ${SIDEBAR}, ${PLAYER}, ${CARD}`); // without schemes, the theme brings its own colors
  if (!theme) css += await readFile("basic.css");
  if (theme?.full) css += `\n${theme.code}\n${known?.fix || ""}\n`;
  for (const s of all) if (s.type === "snippet" && s.enabled) css += `\n/* ${s.file.replace(/\*\//g, "")} */\n${s.code}\n`;
  // Browsers ignore @import (used for fonts) anywhere but at the top
  const imports = [];
  css = css.replace(/@import\s+(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;{}]*;/g, (m) => { imports.push(m); return ""; });
  return imports.join("\n") + css;
}

function checkFile(file, code) {
  if (!TYPES[file.split(".").pop()] || file.includes("/")) throw Error("Use a .js, .css or .ini file name.");
  if (typeof code !== "string" || !code.trim()) throw Error("The file is empty.");
  if (code.length > MAX_SIZE) throw Error("The file is larger than 2 MB.");
  if (file.endsWith(".ini") && !Object.keys(parseIni(code)).length) throw Error("No [scheme] sections found in this color.ini.");
}
function fileUrl(url) {
  let u = new URL(url);
  const gh = u.hostname === "github.com" && u.pathname.match(/^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/);
  if (gh) u = new URL(`https://raw.githubusercontent.com/${gh[1]}/${gh[2]}`);
  if (u.protocol !== "https:" || !HOSTS.includes(u.hostname)) throw Error("Use a GitHub, Gist (raw) or jsDelivr file link.");
  return u;
}
const cleanMeta = (m) => m && Object.fromEntries(["name", "author", "description", "type"].filter((k) => typeof m[k] === "string").map((k) => [k, m[k].slice(0, 300)]));
async function download(u) {
  const r = await fetch(u, { credentials: "omit", cache: "no-cache", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error(`Download failed (HTTP ${r.status}).`);
  return r.text();
}

const canRunUserCode = () => { try { return !!chrome.userScripts.getScripts(); } catch { return false; } };

async function run(item, tabId) {
  const target = { tabId };
  try {
    if (item.path) await chrome.scripting.executeScript({ target, world: "MAIN", files: [item.path].flat() });
    else {
      if (!canRunUserCode()) return "needs-permission";
      const [r] = await chrome.userScripts.execute({ target, world: "MAIN", js: [{ code: item.code }] });
      if (r?.error) return r.error;
    }
    return null;
  } catch (e) { return e.message; }
}

// The ad blocker has to be there before the page's own scripts, which run() is too late for
async function early(all) {
  const id = "adBlock", item = all.find((i) => i.path === "custom/adBlock.js" && i.enabled), [now] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (item && !now) await chrome.scripting.registerContentScripts([{ id, js: [item.path], matches: ["https://music.youtube.com/*"], runAt: "document_start", world: "MAIN" }]);
  else if (!item && now) await chrome.scripting.unregisterContentScripts({ ids: [id] });
}
chrome.runtime.onInstalled.addListener(async () => early(await items(await load())).catch(() => {}));

// For ops.community. Only one at a time: GitHub allows few searches a minute. If it refused a part, try again in 10 minutes.
let listing = null;
async function listThemes({ refresh } = {}) {
  const { community: kept } = await chrome.storage.local.get("community");
  if (kept?.v === 2 && !refresh && Date.now() - kept.at < DAY) return kept; // v 2: with every color scheme
  const picked = JSON.parse((await readFile("community.json")) || "[]");
  const get = (u) => fetch(u, { credentials: "omit", signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r : Promise.reject(Error(`HTTP ${r.status}`))));
  const page = async (n) => (await get(`https://api.github.com/search/repositories?q=topic:spicetify-themes&sort=stars&per_page=100&page=${n}`)).json();
  let repos, missed = false;
  try {
    const first = await page(1), rest = Math.min(9, Math.ceil(first.total_count / 100) - 1); // GitHub stops at 1000 results
    repos = [first, ...(await Promise.all(Array.from({ length: Math.max(0, rest) }, (_, n) => page(n + 2).catch(() => { missed = true; return { items: [] }; }))))].flatMap((p) => p.items);
    repos = [...new Map(repos.map((r) => [r.full_name, r])).values()];
  } catch { return kept || { at: 0, items: picked, offline: true }; }
  const found = await Promise.all(repos.map(async (r) => {
    try {
      const base = (b) => `https://raw.githubusercontent.com/${r.full_name}/${b || r.default_branch}/`;
      const list = [await (await get(`${base()}manifest.json`)).json()].flat().filter((m) => typeof m.schemes === "string" && m.name && !/legacy|beta|pre-release|historical/i.test(m.name));
      return await Promise.all(list.map(async (m) => {
        try {
          const url = new URL(m.schemes, base(m.branch)), schemes = parseIni(await download(fileUrl(url.href))), all = Object.values(schemes);
          return all.length && { type: "theme", name: String(m.name).slice(0, 60), author: r.owner.login, stars: r.stargazers_count, repo: r.html_url, url: url.href, colors: all[0], count: all.length, schemes };
        } catch { return null; }
      }));
    } catch { return null; } // no manifest: not a theme that can be listed
  }));
  const community = { v: 2, at: Date.now() - (missed ? DAY - 6e5 : 0), items: [...picked, ...found.flat().filter(Boolean).sort((a, b) => b.stars - a.stars)] };
  await chrome.storage.local.set({ community });
  return community;
}

const ops = {
  async state(_, __, state) {
    // First start, a restored backup, or an update from a version that came with these files: download what should be installed
    let storeError = "";
    try {
      if (!state.catalog.at) state.catalog = await fetchCatalog();
      await ensure([...new Set([...Object.keys(state.enabled).filter((id) => state.enabled[id] !== null), state.theme])].filter((id) => state.catalog.items.some((c) => c.id === id)), state);
    } catch (e) { storeError = e.message; }
    const all = await items(state);
    await early(all).catch(() => {}); // it still runs with the others then
    await chrome.storage.local.set({ css: await buildCSS(state, all) });
    return {
      items: all.map(({ code, path, ...i }) => i),
      theme: state.theme, scheme: state.scheme, storeError, updates: [...state.updates.filter((u) => all.some((i) => i.id === u)), ...storeUpdates(state)], canRunUserCode: canRunUserCode(), version: chrome.runtime.getManifest().version, newer: newer(state),
    };
  },
  // Runs enabled extensions by id. Returns {id: error|null}. Files run together, in order, in a single injection.
  async run({ ids }, tabId, state) {
    const out = {}, want = (await items(state)).filter((i) => i.type === "extension" && i.enabled && ids.includes(i.id));
    const files = want.filter((i) => i.path), failed = files.length > 1 && await run({ path: files.map((i) => i.path) }, tabId);
    await Promise.all(want.map(async (i) => { out[i.id] = i.path && failed === null ? null : await run(i, tabId); })); // started in order
    return out;
  },
  async toggle({ id, on }, tabId, state) {
    if (on) await ensure([id], state);
    state.enabled[id] = !!on;
    await chrome.storage.local.set({ enabled: state.enabled });
    return ops.state(null, tabId, state);
  },
  async theme({ id, scheme }, tabId, state) {
    if (id) await ensure([id], state);
    for (const t of [state.theme, id]) if (t) state.enabled[t] = true; // turning a theme off keeps it installed
    Object.assign(state, { theme: id || "", scheme: scheme || "" });
    await chrome.storage.local.set({ theme: state.theme, scheme: state.scheme, enabled: state.enabled });
    return ops.state(null, tabId, state);
  },
  async add({ file, code, url, meta }, tabId, state) {
    file = String(file).split("/").pop().replace(/[^\w.+ -]/g, "_");
    checkFile(file, code);
    const id = `app:${file}`, old = state.added.find((a) => a.file === file);
    state.added = [...state.added.filter((a) => a !== old), { file, code, ...(url && { url }), ...(meta && { meta }) }];
    state.updates = state.updates.filter((u) => u !== id);
    delete state.enabled[id];
    await chrome.storage.local.set({ added: state.added, enabled: state.enabled, updates: state.updates });
    return { ...(await ops.state(null, tabId, state)), addedId: id };
  },
  async addUrl({ url, meta }, tabId, state) {
    const u = fileUrl(url), code = await download(u);
    const [, owner, repo] = u.pathname.replace(/^\/gh\//, "/").split("/");
    const base = decodeURIComponent(u.pathname).split("/").pop(), ext = base.split(".").pop();
    // Many projects call their file color.ini or user.css, so those are named after the project
    let file = meta?.name ? `${meta.name}.${ext}` : /^(color|colors|user|theme|style|styles|index|main)\.\w+$/i.test(base) ? `${repo.split("@")[0]}.${ext}` : base;
    if (state.added.some((a) => a.url && a.url !== u.href && a.file === file.replace(/[^\w.+ -]/g, "_"))) file = `${owner}-${file}`;
    return ops.add({ file, code, url: u.href, meta: cleanMeta(meta) }, tabId, state);
  },
  // Looks at the links that added items came from, at most once a day unless asked. Nothing is changed until the user presses Update.
  async checkUpdates({ force } = {}) {
    const { checkedAt = 0 } = await chrome.storage.local.get("checkedAt"), { added, updates } = await load();
    const answer = async (own, failed) => { const now = await load(); return { updates: [...own, ...storeUpdates(now)], newer: newer(now), failed }; };
    if (!force && Date.now() - checkedAt < DAY) return answer(updates, 0);
    let failed = 0;
    await fetchCatalog().catch(() => { failed++; });
    const found = await Promise.all(added.filter((a) => a.url).map((a) => download(new URL(a.url)).then((code) => code !== a.code && `app:${a.file}`, () => { failed++; return updates.includes(`app:${a.file}`) && `app:${a.file}`; })));
    const res = found.filter(Boolean);
    await chrome.storage.local.set({ updates: res, checkedAt: Date.now() });
    return answer(res, failed);
  },
  // Asks the store for its current list. Used when the Marketplace opens.
  async catalog({ force } = {}) {
    const { catalog } = await load();
    if (!force && Date.now() - catalog.at < HOUR) return { changed: false };
    await fetchCatalog();
    return { changed: true };
  },
  async update({ id }, tabId, state) {
    const entry = inStore(id) && state.catalog.items.find((c) => c.id === id);
    if (entry) {
      state.files[id] = await fetchItem(entry); // keeps its on/off setting
      await chrome.storage.local.set({ files: state.files });
      return ops.state(null, tabId, state);
    }
    const a = state.added.find((x) => `app:${x.file}` === id);
    if (!a?.url) throw Error("This item has no link to update from.");
    const code = await download(new URL(a.url));
    checkFile(a.file, code);
    a.code = code; // keeps its on/off setting
    state.updates = state.updates.filter((u) => u !== id);
    await chrome.storage.local.set({ added: state.added, updates: state.updates });
    return ops.state(null, tabId, state);
  },
  // Everything needed to set up another computer. Files added from Terminal are included as code.
  async backup(_, __, state) {
    const custom = (await items(state)).filter((i) => i.source === "cli").map((i) => ({ file: i.file, code: i.code, cli: true }));
    return { spicetube: 1, version: chrome.runtime.getManifest().version, date: new Date().toISOString(), enabled: state.enabled, theme: state.theme, scheme: state.scheme, account: state.account, accounts: state.accounts, added: [...state.added, ...custom] };
  },
  async restore({ data }, tabId) {
    if (data?.spicetube !== 1 || !Array.isArray(data.added) || typeof data.enabled !== "object") throw Error("This isn't a Spicetube backup file.");
    const index = await packaged(), enabled = {}, added = [], accounts = {};
    let theme = String(data.theme || "");
    for (const [k, v] of Object.entries(data.enabled || {})) if (v === null || typeof v === "boolean") enabled[k] = v;
    for (const { file, code, url, meta, cli } of data.added) {
      checkFile(String(file), code);
      const from = `custom/${file}`, to = `app:${file}`;
      if (cli) {
        if (index.includes(from)) continue; // same computer, the file is still there
        if (added.some((a) => a.file === file) || data.added.some((a) => !a.cli && a.file === file)) continue;
        if (from in enabled) { enabled[to] = enabled[from]; delete enabled[from]; }
        if (theme === from) theme = to;
      }
      added.push({ file, code, ...(url && { url: fileUrl(url).href }), ...(meta && { meta: cleanMeta(meta) }) });
    }
    for (const [k, a] of Object.entries(data.accounts || {})) if (/^\w+$/.test(k) && Array.isArray(a?.on)) accounts[k] = { theme: String(a.theme || ""), scheme: String(a.scheme || ""), on: a.on.map(String) };
    const { catalog, files } = await load();
    for (const id of Object.keys(files)) if ((enabled[id] ?? null) === null && theme !== id) delete files[id];
    const state = { enabled, theme, scheme: String(data.scheme || ""), added, updates: [], files, catalog, account: String(data.account || ""), accounts };
    await chrome.storage.local.set({ ...state, checkedAt: 0 });
    return ops.state(null, tabId, state);
  },
  async reset(_, tabId) {
    await chrome.storage.local.clear();
    return ops.state(null, tabId, await load());
  },
  // The phone helper also deletes itself and the folder the install command made. Scripts in Safari and Firefox can't remove themselves (self: false).
  async uninstall() {
    const r = (await chrome.permissions.contains({ origins: ["http://127.0.0.1:38521/*"] })) && await fetch("http://127.0.0.1:38521/uninstall", { method: "POST", body: "", signal: AbortSignal.timeout(5000) }).catch(() => null);
    await chrome.storage.local.clear();
    const self = !!chrome.management?.uninstallSelf; // needs no permission
    if (self) setTimeout(() => chrome.management.uninstallSelf(), 300); // after the answer
    return { self, helperLeft: !!r && !r.ok }; // left: an older helper, or one from the .pkg, which needs the password
  },
  // Themes other people made: the ones Spicetify's own Marketplace lists (GitHub topic "spicetify-themes"), of which only the colors
  // work here, and those in community.json, which were made for YouTube Music. Kept for a day.
  community(args) { return (listing ??= listThemes(args).finally(() => { listing = null; })); },
  // Timed lyrics from KuGou. It has no permission for web pages to read it, so it goes through here.
  async kugou({ title, artist, secs }) {
    const get = async (u, params) => (await fetch(`${u}?${String(new URLSearchParams(params)).replace(/\+/g, "%20")}`, { credentials: "omit", signal: AbortSignal.timeout(10000) })).json();
    const norm = (s) => String(s).normalize("NFKD").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
    const same = (a, b) => { a = norm(a); b = norm(b); return a && b && (a.includes(b) || b.includes(a)); };
    const songs = (await get("https://mobileservice.kugou.com/api/v3/search/song", { version: 9108, plat: 0, pagesize: 8, showtype: 0, keyword: `${artist} ${title}` })).data?.info || [];
    const song = songs.find((s) => Math.abs(s.duration - secs) < 4 && same(s.songname, title) && same(s.singername, artist));
    if (!song) return { lrc: null };
    // The lyrics can belong to another song by mistake, so their own title has to match too
    const hit = (await get("https://krcs.kugou.com/search", { ver: 1, man: "yes", client: "mobi", hash: song.hash })).candidates?.find((c) => same(c.song, title));
    if (!hit) return { lrc: null };
    const { content } = await get("https://krcs.kugou.com/download", { ver: 1, client: "pc", fmt: "lrc", charset: "utf8", id: hit.id, accesskey: hit.accesskey });
    return { lrc: content ? new TextDecoder().decode(Uint8Array.from(atob(content), (c) => c.charCodeAt(0))) : null };
  },
  // The code is deleted from this computer. Store items can be downloaded again, and Terminal files stay in custom/.
  async remove({ id }, tabId, state) {
    state.added = state.added.filter((a) => `app:${a.file}` !== id);
    if (id.startsWith("app:")) delete state.enabled[id]; else state.enabled[id] = null;
    delete state.files[id];
    if (state.theme === id) state.theme = "";
    state.updates = state.updates.filter((u) => u !== id);
    await chrome.storage.local.set({ updates: state.updates, added: state.added, enabled: state.enabled, theme: state.theme, files: state.files });
    return ops.state(null, tabId, state);
  },
  // Reads the public embed page, which lists up to 100 songs and needs no Spotify login or API key
  async spotify({ url }) {
    const m = String(url).match(/(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:embed\/)?|spotify:)(playlist|album)[/:](\w{22})(?!\w)/);
    if (!m) throw Error("Paste a Spotify link like https://open.spotify.com/playlist/...");
    const r = await fetch(`https://open.spotify.com/embed/${m[1]}/${m[2]}`, { credentials: "omit", signal: AbortSignal.timeout(20000) }).catch((e) => ({ hint: e.hint })); // hint: from install/userscript.mjs
    if (!r.ok) throw Error(r.hint || "Couldn't reach Spotify. Try again.");
    const json = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1];
    const entity = json && JSON.parse(json).props?.pageProps?.state?.data?.entity;
    if (!entity?.trackList) throw Error("Spotify won't show that playlist. It may be private or deleted. Use a CSV file for private playlists.");
    const tracks = entity.trackList.filter((t) => t.entityType === "track" && t.title).map((t) => ({ title: t.title, subtitle: t.subtitle || "", duration: t.duration || 0 }));
    return { name: entity.name || entity.title || "Spotify playlist", truncated: entity.trackList.length >= 100, tracks };
  },
  // Phone Sync: passes requests on to YouTube's cast service, which web pages may not talk to themselves
  async connect({ path, query, body }) {
    // Spicetube Connect (connect/main.swift), if it is installed. Answers when a phone on the same Wi-Fi picked this computer, or after 20 seconds.
    if (path === "nearby") {
      if (!(await chrome.permissions.contains({ origins: ["http://127.0.0.1:38521/*"] }))) return {};
      return fetch(`http://127.0.0.1:38521/${query.first ? "hello" : "poll"}`, { method: "POST", body: "", signal: AbortSignal.timeout(25000) }).then((r) => r.json()).catch(() => ({}));
    }
    if (!["pairing/generate_screen_id", "pairing/get_lounge_token_batch", "pairing/get_pairing_code", "pairing/register_pairing_code", "bc/bind"].includes(path)) throw Error("Unknown request.");
    if (!(await chrome.permissions.contains({ origins: ["https://www.youtube.com/*"] }))) return { denied: true };
    const waiting = query.RID === "rpc"; // answered when the phone does something. Chrome stops service workers after 30 seconds, so give up before that and let the page ask again.
    try {
      const r = await fetch(`https://www.youtube.com/api/lounge/${path}?${new URLSearchParams(query)}`, { method: body ? "POST" : "GET", body: body && new URLSearchParams(body), credentials: "omit", signal: AbortSignal.timeout(waiting ? 25000 : 15000) });
      return { status: r.status, text: await r.text() };
    } catch (e) { if (waiting && e.name === "TimeoutError") return { status: 200, text: "" }; throw e; }
  },
  async openSettings() {
    await chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    return {};
  },
};

// One at a time, so read-modify-write on storage never races
let queue = Promise.resolve();
const SLOW = new Set(["connect", "community", "catalog", "kugou", "spotify", "checkUpdates"]); // only wait for the internet, so nothing should wait for them
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.origin !== "https://music.youtube.com" || !Object.hasOwn(ops, msg.op)) return;
  if (msg.op === "state") restartIfUpdated().catch(() => {});
  const work = async () => {
    const state = await load();
    if (msg.account && msg.account !== state.account && !SLOW.has(msg.op)) await switchTo(msg.account, state);
    reply(await ops[msg.op](msg.args || {}, sender.tab.id, state));
  }, fail = (e) => reply({ error: e.message });
  if (SLOW.has(msg.op)) work().catch(fail); else queue = queue.then(work).catch(fail);
  return true;
});

// The install command updates by replacing the files. The browser goes on with the old ones until the extension restarts.
async function restartIfUpdated() {
  const there = JSON.parse((await readFile("manifest.json")) || "null")?.version;
  if (there && there !== chrome.runtime.getManifest().version) chrome.runtime.reload();
}
chrome.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  if (reason === "update" && previousVersion !== chrome.runtime.getManifest().version) for (const t of await chrome.tabs.query({ url: "https://music.youtube.com/*" })) chrome.tabs.reload(t.id);
});

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: "https://music.youtube.com/" }));
