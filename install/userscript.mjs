// node install/userscript.mjs: builds site/spicetube.user.js, for browsers that can't load the extension: Safari with the free Userscripts app, Firefox with Violentmonkey.
// It is the same code as the extension. Only the few chrome.* functions that sw.js and bridge.js use are replaced below.
import fs from "node:fs";
const root = new URL("../", import.meta.url), read = (p) => fs.readFileSync(new URL(p, root), "utf8").replaceAll("\r\n", "\n"), list = (d) => fs.readdirSync(new URL(d, root)).filter((f) => /\.(m?js|css|ini)$/.test(f)).sort();
const manifest = JSON.parse(read("extension/manifest.json")), page = manifest.content_scripts.find((c) => c.world === "MAIN").js;
const files = Object.fromEntries(["community.json", "theme-map.css", "basic.css", ...page].map((f) => [f, read(`extension/${f}`)]));
for (const f of JSON.parse(read("extension/index.json"))) files[f] = read(`extension/${f}`);
for (const f of list("store")) files[`bundled/${f}`] = read(`store/${f}`);
files["index.json"] = JSON.stringify([...JSON.parse(read("extension/index.json")), ...list("store").map((f) => `bundled/${f}`)]);
const sw = read("extension/sw.js"), start = 'importScripts("parse.js");\n';
if (sw.split(start).length !== 2) throw Error("sw.js no longer starts with importScripts");
const url = "https://spicetube-website.vercel.app/spicetube";

// Runs in the page. Safari can't blur what is drawn on a canvas, which several add-ons do with the cover: enlarging a tiny copy step by step looks the same.
// ponytail: ignores saturate(), so Glass's "color" setting does nothing there
function blurForSafari() {
  const P = CanvasRenderingContext2D.prototype, draw = P.drawImage;
  if ("filter" in P) return;
  P.drawImage = function (img, ...a) {
    const px = +/blur\(([\d.]+)px/.exec(this.filter)?.[1], dim = +(/brightness\(([\d.]+)/.exec(this.filter)?.[1] ?? 1);
    if (!px || a.length !== 4) return draw.call(this, img, ...a);
    const [x, y, w, h] = a;
    let from = img;
    for (let s = Math.min(1, 1.5 / px), last = false; !last; s *= 2) {
      last = s * 2 >= 1;
      const c = document.createElement("canvas"), to = c.getContext("2d");
      c.width = Math.max(2, w * s); c.height = Math.max(2, h * s); to.imageSmoothingQuality = "high";
      draw.call(to, from, 0, 0, c.width, c.height); from = c;
    }
    draw.call(this, from, x, y, w, h);
    if (dim < 1) { this.save(); this.fillStyle = `rgba(0,0,0,${1 - dim})`; this.fillRect(x, y, w, h); this.restore(); }
  };
}

// Everything in here runs next to the page, where GM functions work. The page's own scripts can't reach it.
function setup(FILES, VERSION, PAGE, BLUR) {
  const HERE = "spicetube-file:", heard = [], changed = [], keys = ["enabled", "theme", "scheme", "added", "updates", "files", "catalog", "community", "checkedAt", "css", "account", "accounts"];
  // Runs code in the page itself. YouTube only allows scripts that carry its number for this visit, so this waits until the first one is there.
  const allow = window.trustedTypes?.createPolicy ? trustedTypes.createPolicy("spicetube-userscript", { createScript: (s) => s }) : { createScript: (s) => s };
  const nonce = new Promise((done) => {
    const look = () => { const s = document.querySelector("script[nonce]"); if (s) { watch.disconnect(); done(s.nonce || s.getAttribute("nonce")); } return s; };
    const watch = new MutationObserver(look);
    if (!look()) { watch.observe(document, { childList: true, subtree: true }); addEventListener("load", () => done(""), { once: true }); }
  });
  const inject = async (code, name) => {
    const s = document.createElement("script");
    s.nonce = await nonce;
    s.textContent = allow.createScript(`${code}\n//# sourceURL=${HERE}/${encodeURI(name)}`);
    document.documentElement.append(s); s.remove();
  };
  const EARLY = "spicetube-early"; // read before anything else, because GM storage answers too late for the ad blocker
  const first = localStorage.getItem(EARLY) ?? "custom/adBlock.js"; // on from the very first visit; "" = turned off
  if (FILES[first]) inject(FILES[first], first);
  inject(BLUR, "blur.js");
  for (const f of PAGE) inject(FILES[f], f);

  const chrome = {
    runtime: {
      id: "spicetube", getManifest: () => ({ version: VERSION }), getURL: (p) => HERE + p, onInstalled: { addListener() {} }, onMessage: { addListener: (f) => heard.push(f) },
      sendMessage: (msg) => new Promise((reply) => heard.forEach((f) => f(msg, { id: "spicetube", origin: location.origin, tab: { id: 0 } }, reply))),
    },
    storage: {
      local: {
        async get(want) { const out = {}; await Promise.all([want].flat().map(async (k) => { const v = await GM.getValue(k); if (v !== undefined && v !== null) out[k] = JSON.parse(v); })); return out; },
        async set(all) { await Promise.all(Object.entries(all).map(([k, v]) => GM.setValue(k, JSON.stringify(v)))); changed.forEach((f) => f(Object.fromEntries(Object.entries(all).map(([k, newValue]) => [k, { newValue }])))); },
        async clear() { await Promise.all(keys.map((k) => GM.deleteValue(k))); },
      },
      onChanged: { addListener: (f) => changed.push(f) },
    },
    scripting: {
      async executeScript({ files }) { for (const f of files) await inject(FILES[f], f); },
      getRegisteredContentScripts: async () => (localStorage.getItem(EARLY) ? [{}] : []),
      registerContentScripts: async ([{ js }]) => localStorage.setItem(EARLY, js[0]), unregisterContentScripts: async () => localStorage.setItem(EARLY, ""),
    },
    userScripts: { getScripts: () => [], async execute({ js }) { for (const { code } of js) await inject(code, "added.js"); return [{}]; } },
    // Safari only lets Userscripts reach the sites that were allowed, so not the phone helper
    permissions: { contains: async ({ origins }) => !(GM.info?.scriptHandler === "Userscripts" && origins[0].startsWith("http://127.")) }, tabs: { create: async ({ url }) => open(url) }, action: { onClicked: { addListener() {} } },
  };
  // Only what sw.js needs from fetch. GM requests may go to other sites, which the page's own may not.
  const fetch = (to, { method = "GET", body, signal } = {}) => {
    const u = String(to), answer = (status, text) => ({ ok: status >= 200 && status < 300, status, text: async () => text, json: async () => JSON.parse(text) });
    if (u.startsWith(HERE)) return Promise.resolve(answer(u.slice(HERE.length) in FILES ? 200 : 404, FILES[u.slice(HERE.length)]));
    if (u.endsWith("storage.googleapis.com/catalog.json")) return Promise.resolve(answer(200, '{"items":[]}')); // all store items are in this file already
    // Phone Sync's service is on this site too, where Safari needs no permission for it
    const lounge = "https://www.youtube.com/api/lounge/";
    if (u.startsWith(lounge)) return window.fetch(`${location.origin}/api/lounge/${u.slice(lounge.length)}`, { method, body: body && String(body), headers: body ? { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" } : {}, credentials: "omit", signal }).then(async (r) => answer(r.status, await r.text())).catch((e) => { throw signal?.aborted ? signal.reason : e; }); // Safari calls a timeout an AbortError
    // Safari only lets Userscripts reach sites that the user allowed or that allow everyone
    const safari = GM.info?.scriptHandler === "Userscripts", host = new URL(u).hostname;
    if (safari && host.endsWith(".kugou.com")) return ask().catch(() => answer(200, "{}")); // counts as "nothing found", so the other lyrics sources are used
    if (safari && host === "open.spotify.com") return ask().catch((e) => { throw Object.assign(e, { hint: "Safari doesn't let Spicetube reach Spotify yet. Open open.spotify.com in Safari, click the </> icon next to the address bar, choose Always Allow on This Website, then try again here. Or use a CSV file." }); });
    return ask();
    function ask() { return new Promise((done, fail) => {
      signal?.addEventListener("abort", () => fail(signal.reason));
      const form = body instanceof URLSearchParams;
      const sent = (GM.xmlHttpRequest || GM.xmlhttpRequest)({ url: u, method, data: body === undefined ? undefined : String(body), headers: { ...(form && { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }), ...(u.startsWith("http://127.0.0.1:") && { "X-Spicetube": "1" }) }, anonymous: true, onload: (r) => done(answer(r.status, r.responseText)), onerror: () => fail(TypeError("Failed to fetch")), ontimeout: () => fail(TypeError("Failed to fetch")) });
      sent?.catch?.(() => fail(TypeError("Failed to fetch")));
    }); }
  };
  return { chrome, fetch };
}

const head = `// ==UserScript==
// @name         Spicetube
// @namespace    spicetube
// @version      ${manifest.version}
// @description  ${manifest.description}
// @match        https://music.youtube.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
${["getValue", "setValue", "deleteValue", "xmlHttpRequest"].map((g) => `// @grant        GM.${g}`).join("\n")}
${[...new Set(manifest.host_permissions.map((h) => new URL(h.replace("*.", "").replace("/*", "/")).hostname))].concat("api.github.com").map((h) => `// @connect      ${h}`).join("\n")}
// @updateURL    ${url}.meta.js
// @downloadURL  ${url}.user.js
// ==/UserScript==
`;
const code = `${head}(() => {
const window = document.defaultView; // Violentmonkey has its own window, which messages from the page never come from
if (window.top !== window) return;
const { chrome, fetch } = (${setup})(${JSON.stringify(files)}, ${JSON.stringify(manifest.version)}, ${JSON.stringify(page)}, ${JSON.stringify(`(${blurForSafari})()`)});
(() => {
${read("extension/parse.js")}
${sw.replace(start, "")}
})();
${read("extension/bridge.js")}
})();
`;
new Function(code); // stops here if it isn't valid
fs.writeFileSync(new URL("site/spicetube.user.js", root), code);
fs.writeFileSync(new URL("site/spicetube.meta.js", root), head);
console.log(`Built site/spicetube.user.js (${manifest.version}, ${Math.round(code.length / 1024)} KB, ${JSON.parse(files["index.json"]).length} items)`);
