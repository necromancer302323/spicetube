// NAME: Synced Lyrics
// AUTHOR: Spicetube
// DESCRIPTION: Lyrics that follow the song and highlight the line being sung, on their own page, in a small panel and in full screen. Click a line to jump to it. Looks in LRCLIB, KuGou and YouTube Music. Right-click the button for settings.
(() => {
  const { h, icon, Player, LocalStorage, CustomApp, Settings } = Spicetube, ID = "bundled/popupLyrics.js";
  document.head.append(h("style", {}, `
  body:has(>.spicetube-app)>.lyr{display:none!important}
  .lyr{position:fixed;right:24px;bottom:96px;width:380px;height:min(560px,calc(100vh - 190px));display:flex;flex-direction:column;border-radius:14px;background:var(--spice-card);color:var(--spice-text);z-index:9999;box-shadow:0 12px 48px rgba(0,0,0,.5);font-family:Roboto,sans-serif;resize:both;transform-origin:bottom right;overflow:hidden;min-width:260px;min-height:200px}
  .lyr header{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 8px 18px;font-size:14px;font-weight:600;gap:8px}.lyr-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lyr-body{flex:1;overflow:auto;padding:8px 18px 40%;font-size:calc(20px*var(--lyr-size,1));line-height:1.35;font-weight:700;white-space:pre-wrap;position:relative}
  .lyr-body button{all:unset;display:block;width:100%;padding:7px 0;cursor:pointer;color:var(--spice-subtext);opacity:.55;transform:scale(.95);transform-origin:var(--lyr-align,left) center;transition:transform .4s var(--spicetube-ease),opacity .3s ease-out,color .3s ease-out}
  .lyr-body button{text-align:var(--lyr-align,left)}.lyr-body.plain{text-align:var(--lyr-align,left)}.lyr header small{font-weight:400;color:var(--spice-subtext);flex:none}.lyr-body button.now{color:var(--lyr-now,var(--spice-text))!important}
  .lyr-body button:hover{opacity:.9}.lyr-body button.now{color:var(--spice-text);opacity:1;transform:none}
  .lyr-body:not(.plain){--from:translateY(12px);animation:spicetube-in .35s var(--spicetube-ease)} /* when the lyrics of a song arrive */
  html.spicetube-lite .lyr-body,html.spicetube-lite .lyr-body button{animation:none;transition:none}@media(prefers-reduced-motion:reduce){.lyr-body,.lyr-body button{animation:none!important;transition:none!important}}
  .lyr-body.plain{font-weight:400;font-size:calc(15px*var(--lyr-size,1));line-height:1.7}
  .lyr header>span{flex:1}
  /* Its own page, and full screen: big lines, with the current one near the middle */
  .lyr.full{position:relative;inset:auto;width:100%;height:100%;min-height:0;min-width:0;resize:none;border-radius:0;box-shadow:none;background:none;color:#fff}.lyr.full header{display:none}
  .lyr.full .lyr-body{padding:30vh 4% 30vh 0;scrollbar-width:none;font-size:calc(clamp(22px,min(2.6vw,4.6vh),46px)*var(--lyr-size,1));line-height:1.25;mask-image:linear-gradient(transparent,#000 18%,#000 78%,transparent)}
  .lyr.full .lyr-body button{padding:.32em 0;color:#fff;opacity:.4}.lyr.full .lyr-body button:hover{opacity:.75}.lyr.full .lyr-body button.now{opacity:1}
  .lyr.full .lyr-body{scrollbar-width:none!important}.lyr.full .lyr-body::-webkit-scrollbar{display:none!important}
  .lyr.full .lyr-body.plain{font-size:calc(clamp(17px,2.4vh,24px)*var(--lyr-size,1));padding-block:12vh}
  /* In YouTube Music's own Lyrics tab, once timed lyrics are there. Until then, and for songs without them, its own stay. */
  .lyr.tab{position:absolute;inset:0;width:auto;height:auto;min-width:0;min-height:0;resize:none;border-radius:0;box-shadow:none;background:none}.lyr.tab header,ytmusic-tab-renderer:not(.lyr-synced)>.lyr{display:none}
  .lyr.tab .lyr-body{scrollbar-width:none;font-size:calc(24px*var(--lyr-size,1));padding:8px 0 50%;mask-image:linear-gradient(#000 78%,transparent)}
  ytmusic-tab-renderer.lyr-synced{position:relative;overflow:hidden!important}ytmusic-tab-renderer.lyr-synced>:not(.lyr){display:none!important}
  .lyr-btn{position:absolute!important;top:20px;right:68px;color:#fff!important}
  .spicetube-guide-entry:has(.lyr-entry){display:none!important}
  .lyr-page{position:absolute;inset:0;display:grid;grid-template:minmax(0,1fr) auto minmax(0,1fr)/minmax(0,1fr) minmax(0,1fr);gap:3vh 4vw;padding:0 4vw;box-sizing:border-box;overflow:hidden;background:#111;color:#fff;text-align:center}
  .lyr-page>*{position:relative}.lyr-page>canvas{position:absolute;inset:0;width:100%;height:100%}
  .lyr-page>img{width:min(50vh,30vw);aspect-ratio:1;object-fit:cover;border-radius:12px;place-self:center}
  .lyr-page>div{min-width:0;padding-bottom:3vh}.lyr-page :is(b,span){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lyr-page b{font-size:clamp(20px,3.6vh,40px);line-height:1.2}.lyr-page span{font-size:clamp(14px,2.2vh,22px);opacity:.75;margin-top:4px}
  .lyr-page>.lyr{grid-area:1/2/4/3}.lyr-page>img{grid-area:2/1}.lyr-page>div{grid-area:3/1} /* equal rows above and below keep the cover in the middle */
  .lyr-page>nav{position:absolute;top:14px;right:18px;z-index:1;display:flex;gap:4px}.lyr-page nav button{color:#fff}
  @media(max-width:900px){.lyr-page{grid-template:minmax(0,1fr)/minmax(0,1fr)}.lyr-page>:is(img,div){display:none}.lyr-page>.lyr{grid-area:1/1}}`));
  const PANEL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v5h-2V6H4v12h6v2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm9 9h8a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z"/></svg>';
  const title = h("span", { className: "lyr-title" }), from = h("small", { title: "Where these lyrics came from" }), body = h("div", { className: "lyr-body" });
  const round = (label, ic, onclick) => h("button", { type: "button", className: "spicetube-round", ariaLabel: label, title: label, onclick }, icon(ic, 18));
  const setMode = (float) => { floating = float; LocalStorage.set("lyrics-mode", float ? "float" : "page"); if (float) CustomApp.close(); setFloat(float); if (!float) CustomApp.open("lyrics"); };
  const panel = h("section", { className: "lyr", ariaLabel: "Lyrics", onclick: (e) => e.stopPropagation() }, h("header", {}, title, from, round("Show as a page", "fullscreen", () => setMode(false)), round("Close lyrics", "x", () => toggle())), body);
  let lines = [], shown = null, now = -1;
  const cache = new Map();
  const cfg = Settings.register(ID, { title: "Synced Lyrics", onChange: () => { look(); const now = sources(); if (now !== asked) { asked = now; cache.clear(); shown = null; show(); } else follow(Player.getProgress(), "auto"); }, fields: [
    { key: "size", label: "Text size", type: "range", min: 60, max: 160, step: 5, value: 100, unit: "%" },
    { key: "align", label: "Text position", type: "select", value: "left", options: { left: "Left", center: "Center", right: "Right" } },
    { key: "color", label: "Current line color", type: "select", value: "text", options: { text: "White", accent: "Theme accent" } },
    { key: "shift", label: "Timing (minus = earlier)", type: "range", min: -3, max: 3, step: 0.1, value: 0, unit: " s" },
    { key: "lrclib", label: "Look in LRCLIB", type: "toggle", value: true },
    { key: "kugou", label: "Look in KuGou (Chinese music service)", type: "toggle", value: true },
    { key: "ytm", label: "Look in YouTube Music (not timed)", type: "toggle", value: true },
  ] });
  const sources = () => [cfg.lrclib, cfg.kugou, cfg.ytm].join();
  let asked = sources();
  const look = () => {
    panel.style.setProperty("--lyr-size", cfg.size / 100); panel.style.setProperty("--lyr-align", cfg.align);
    panel.style.setProperty("--lyr-now", cfg.color === "accent" ? "var(--spice-button)" : panel.matches(".full") ? "#fff" : "var(--spice-text)");
  };
  const clean = (s) => s.replace(/\s*[([][^)\]]*(official|video|audio|lyric|remaster|hd|4k|visuali[sz]er)[^)\]]*[)\]]/gi, "").trim();
  // lrclib.net is a free service with occasional hiccups, so try three times
  const get = async (path, params, tries = 3) => {
    try {
      const r = await fetch(`https://lrclib.net/api/${path}?${new URLSearchParams(params)}`);
      if (r.status === 404) return null;
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (tries <= 1) { console.warn("[Synced Lyrics]", path, e.message, JSON.stringify(params)); throw e; }
      await new Promise((r) => setTimeout(r, 1500));
      return get(path, params, tries - 1);
    }
  };
  async function find(t) {
    if (cache.has(t.id)) return cache.get(t.id);
    // Right after a track change the player reports a length of 0, which lrclib rejects
    for (let i = 0; i < 100 && !(Player.getDuration() > 0) && Player.data?.item.id === t.id; i++) await new Promise((r) => setTimeout(r, 100));
    const track_name = clean(t.name), artist_name = t.artists[0]?.name || "", secs = Player.getDuration() / 1000;
    if (!secs) throw Error("song length unknown");
    // Timed lyrics from anywhere are better than plain ones, so keep looking until some turn up
    let hit = null, failed = 0;
    if (cfg.lrclib) hit = await lrclib(track_name, artist_name, secs).catch(() => { failed++; return null; });
    if (!hit?.syncedLyrics && !hit?.instrumental && cfg.kugou) {
      const { lrc } = await Spicetube._call("kugou", { title: t.name, artist: artist_name, secs }).catch(() => { failed++; return {}; });
      const synced = lrc && tidy(lrc);
      if (synced) hit = { syncedLyrics: synced, source: "KuGou" };
    }
    if (!hit && cfg.ytm) {
      const plainLyrics = await youtube(t.id).catch(() => { failed++; return null; });
      if (plainLyrics) hit = { plainLyrics, source: "YouTube Music" };
    }
    if (!hit && failed) throw Error("a lyrics source couldn't be reached");
    if (hit) cache.set(t.id, hit);
    return hit;
  }
  // KuGou puts the title and the credits in the first lines. Songs without words get a single line saying so.
  function tidy(lrc) {
    const rows = lrc.split(/\r?\n/).filter((l) => /^\[\d+:[\d.]+\]/.test(l)), body = (l) => l.replace(/^\[[^\]]*\]/, "").trim();
    const credit = (s, i) => /^[^:：]{1,40}(by|作词|作曲|编曲|制作人|词|曲)\s*[:：]/i.test(s) || (i === 0 && / - /.test(s));
    let start = 0;
    while (start < rows.length && (!body(rows[start]) || credit(body(rows[start]), start))) start++;
    const rest = rows.slice(start);
    return rest.length > 3 && !/纯音乐/.test(rest[0]) ? rest.join("\n") : null;
  }
  async function youtube(videoId) {
    const api = (path, body) => document.querySelector("ytmusic-app").networkManager.fetch(path, body);
    const tabs = (await api("/next", { videoId, isAudioOnly: true })).contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];
    const browseId = tabs.map((x) => x.tabRenderer?.endpoint?.browseEndpoint?.browseId).find((x) => /^MPLY/.test(x));
    if (!browseId) return null;
    const shelf = (await api("/browse", { browseId })).contents?.sectionListRenderer?.contents?.[0]?.musicDescriptionShelfRenderer;
    return shelf?.description?.runs?.map((r) => r.text).join("").replace(/\r/g, "") || null;
  }
  async function lrclib(track_name, artist_name, secs) {
    let hit = await get("get", { track_name, artist_name, duration: Math.round(secs) });
    if (!hit?.syncedLyrics) {
      const all = (await get("search", { q: `${artist_name} ${track_name}` }).catch((e) => { if (!hit) throw e; })) || [];
      hit = all.find((x) => x.syncedLyrics && Math.abs(x.duration - secs) < 4) || hit || all.find((x) => x.plainLyrics && Math.abs(x.duration - secs) < 10);
    }
    return hit && (hit.syncedLyrics || hit.plainLyrics || hit.instrumental) ? { ...hit, source: "LRCLIB" } : null;
  }
  async function show() {
    const t = Player.data?.item;
    // During an ad the player reports the ad's length; songchange fires again once the song starts
    if (!panel.isConnected || !t || shown === t.id || t.metadata.is_advertisement === "true") return;
    shown = t.id; lines = []; now = -1; title.textContent = t.name; from.textContent = ""; body.className = "lyr-body plain"; body.textContent = "Loading lyrics…";
    let res;
    try { res = await find(t); } catch { if (shown === t.id) { body.textContent = "Couldn't reach the lyrics sources. Close and reopen to retry."; shown = null; } return; }
    if (shown !== t.id) return; // song changed while loading
    from.textContent = res?.source || "";
    if (res?.syncedLyrics) {
      lines = res.syncedLyrics.split("\n").map((l) => l.match(/^\[(\d+):([\d.]+)\]\s*(.*)$/)).filter(Boolean).map((m) => ({ ms: (m[1] * 60 + +m[2]) * 1000, text: m[3] || "♪" }));
      for (const l of lines) l.el = h("button", { type: "button", onclick: () => Player.seek(Math.max(2, l.ms)) }, l.text);
      body.className = "lyr-body"; body.replaceChildren(...lines.map((l) => l.el)); body.scrollTop = 0; now = -1; follow(Player.getProgress(), "auto");
    } else body.textContent = res?.instrumental ? "Instrumental" : res?.plainLyrics || "No lyrics found for this song.";
  }
  Player.addEventListener("songchange", show);
  function follow(ms, behavior = "smooth") {
    if (!lines.length || !panel.isConnected) return;
    const i = lines.findLastIndex((l) => l.ms <= ms + 200 - cfg.shift * 1000);
    if (i === now && behavior === "smooth") return;
    lines[now]?.el.classList.remove("now"); now = i;
    if (i < 0) return;
    lines[i].el.classList.add("now");
    const el = lines[i].el;
    body.scrollTo({ top: el.offsetTop + el.offsetHeight / 2 - body.clientHeight * (panel.matches(".full") ? 0.45 : 0.36), behavior });
  }
  // Checked often, because Spicetube's own progress event only comes 4 times a second and lines would light up late
  setInterval(() => { if (panel.isConnected && lines.length && !document.hidden) follow(Player.getProgress()); }, 50);

  // One panel, moved to wherever it is wanted: a full-screen view, its own page (which looks the same), or a small floating panel
  const backdrop = h("canvas", { width: 480, height: 270 }), name = h("b"), artist = h("span"), cover = h("img", { alt: "", onload: () => {
    const c = backdrop.getContext("2d");
    c.filter = "blur(37px) brightness(.45)"; c.drawImage(cover, -90, -195, 660, 660); // drawn once and stretched, which is much cheaper than a live blur
  } });
  let drawn = null;
  function drawPage() {
    const i = Player.data?.item;
    document.documentElement.classList.toggle("spicetube-paused", !Player.isPlaying());
    if (!i || i.metadata.is_advertisement === "true" || drawn === i.id) return;
    drawn = i.id; name.textContent = i.name; artist.textContent = i.metadata.artist_name;
    cover.src = i.metadata.image_url || `https://i.ytimg.com/vi/${i.id}/hqdefault.jpg`;
  }
  let ready = false, page = null, floating = LocalStorage.get("lyrics-mode") === "float", floatOn = !!LocalStorage.get("lyrics-open"), fullOn = LocalStorage.get("lyrics-full") !== "0";
  const fullView = () => Spicetube.$(".fad") || Spicetube.$(".spb-stage:not([hidden])");
  const setFloat = (on) => { floatOn = on; LocalStorage.set("lyrics-open", on ? "1" : ""); sync(); };
  const btn = new Spicetube.Playbar.Button("Synced lyrics", "lyrics", () => toggle());
  const fadBtn = h("button", { type: "button", className: "spicetube-round lyr-btn", title: "Lyrics", ariaLabel: "Lyrics", onclick: (e) => { e.stopPropagation(); toggle(); } }, icon("lyrics"));
  Settings.attach(btn.element, ID); Settings.attach(fadBtn, ID);
  function sync() {
    const full = fullView(), shownTab = Spicetube.$('ytmusic-player-page ytmusic-tab-renderer[page-type="MUSIC_PAGE_TYPE_TRACK_LYRICS"]'), tab = shownTab?.offsetParent ? shownTab : null, host = full ? (fullOn || page?.isConnected ? full : null) : page?.isConnected ? page : tab ? tab : floatOn ? document.body : null;
    if (full && fadBtn.parentNode !== full) full.append(fadBtn);
    const inTab = tab && host === tab, old = Spicetube.$(".lyr-synced");
    if (old && (old !== host || !lines.length)) old.classList.remove("lyr-synced");
    if (inTab && lines.length && !tab.classList.contains("lyr-synced")) { tab.classList.add("lyr-synced"); tab.scrollTop = 0; follow(Player.getProgress(), "auto"); }
    fadBtn.firstChild.style.opacity = host ? "1" : ".5"; fadBtn.ariaPressed = String(!!host);
    const lit = !!host && !inTab; if (btn.active !== lit) btn.active = lit;
    if (page?.isConnected) { drawPage(); page.parentNode.style.visibility = full ? "hidden" : ""; } // the full-screen view takes over
    else if (page) { page = null; document.documentElement.classList.remove("spicetube-paused"); }
    if (panel.parentNode === host) return;
    if (!host) return panel.remove();
    panel.className = `lyr${inTab ? " tab" : host === document.body ? "" : " full"}`; look();
    host.append(panel);
    panel.style.animation = host === document.body && ready ? "spicetube-in .16s var(--spicetube-ease)" : "";
    panel.style.setProperty("--from", "scale(.96)");
    ready = true;
    show(); follow(Player.getProgress(), "auto");
  }
  function toggle() {
    if (fullView()) { fullOn = !panel.isConnected; if (!fullOn) CustomApp.close(); LocalStorage.set("lyrics-full", fullOn ? "1" : "0"); sync(); }
    else if (page?.isConnected) CustomApp.close();
    else if (floatOn || floating || document.fullscreenElement) setFloat(!floatOn);
    else CustomApp.open("lyrics");
    sync();
  }
  // The page opens from the player bar button, so its sidebar entry is hidden (found by the class on its icon)
  const pageIcon = `<svg class="lyr-entry" viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="${Spicetube.SVGIcons.lyrics}"/></svg>`;
  CustomApp.register({ id: "lyrics", name: "Lyrics", icon: pageIcon, render: (el) => {
    page = h("div", { className: "lyr-page" }, backdrop, cover, h("div", {}, name, artist), h("nav", {}, round("Show as a small panel", PANEL, () => setMode(true)), round("Close lyrics", "x", () => toggle())));
    el.append(page); sync();
  } });
  document.addEventListener("fullscreenchange", sync);
  setInterval(sync, 250);
  sync();
})();
