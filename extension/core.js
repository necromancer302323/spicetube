// The API wrapper: window.Spicetube, shaped like window.Spicetify, backed by YouTube Music internals.
// Runs in the page's own JS context.
(() => {
  if (window.Spicetube) return;
  /** Same as querySelector, but cheap to call often. YouTube Music pages have tens of thousands of elements, and a plain search
   *  that finds nothing walks through all of them. Chrome keeps these live lists up to date and only searches again after a change. */
  const lists = new Map(), parts = new Map(), missing = new Map();
  const OURS = new Set(["fad", "spb-stage", "spicetube-overlay", "spicetube-menu", "spicetube-toast", "spicetube-app"]); // always directly in <body>
  function $(s, r = document) {
    if (r !== document) return r.querySelector(s);
    let p = parts.get(s);
    if (p === undefined) {
      const m = !/[,+~]/.test(s) && s.match(/^([#.]?)([\w-]+)([^\s>]*)(.*)$/);
      parts.set(s, p = m ? { kind: m[1], name: m[2], self: m[3] && m[1] + m[2] + m[3], inside: m[4] && `:scope${m[4]}`, child: m[4].match(/^\s*>\s*([\w-]+)(.*)$/) } : null);
    }
    if (!p || p.kind === "#") return (p && !p.self && !p.inside ? document.getElementById(p.name) : (!p || document.getElementById(p.name)) && document.querySelector(s)) || null;
    const key = p.kind + p.name;
    let list = lists.get(key);
    if (p.kind && OURS.has(p.name) && document.body) list = [...document.body.children].filter((e) => !e.inert && e.classList.contains(p.name)); // inert: on its way out, see leave()
    // An account has either this bar or the older one, so there is no need to look for it all the time
    if (key === "ytmusic-miniplayer" && performance.now() - missing.get(key) < 1000) return null;
    if (!list) lists.set(key, list = p.kind ? document.getElementsByClassName(p.name) : document.getElementsByTagName(p.name));
    for (const el of list) {
      if (p.self && !el.matches(p.self)) continue;
      let hit = el;
      if (p.child) { // "a>b c": only a's own children can be b, but querySelector would walk through everything in a
        const [, name, rest] = p.child;
        hit = null;
        for (const c of el.children) if (c.localName === name && (hit = rest ? c.querySelector(`:scope${rest}`) : c)) break;
      } else if (p.inside) hit = el.querySelector(p.inside);
      if (hit) return hit;
    }
    if (!list.length) missing.set(key, performance.now());
    return null;
  }
  const policy = window.trustedTypes?.createPolicy("spicetube", { createHTML: (s) => s });
  /** YouTube Music blocks plain innerHTML strings (Trusted Types). Use el.innerHTML = Spicetube.html(str). Never pass untrusted text. */
  const html = (s) => (policy ? policy.createHTML(s) : s);
  const guard = (fn, ...a) => { try { return fn(...a); } catch (e) { console.error("[Spicetube]", e); } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(fn, every = 200) { for (;;) { const v = fn(); if (v) return v; await sleep(every); } }

  /** Tiny element builder. Children are inserted as text, so it is safe for song titles. */
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null) continue;
      if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...children.flat().filter((c) => c != null && c !== false));
    return el;
  }

  // ---- Icons (24x24 paths)
  const SVGIcons = {
    spice: "M12 2C9 6 6 8.5 6 13a6 6 0 0 0 12 0c0-2-1-3.700-2-5 0 2-1 3-2 3 .5-3-.5-6.500-2-9zm0 16a3 3 0 0 1-3-3c0-1.500 1-2.500 2-3.500 0 1.500.8 2 1.500 2 .8 0 1.200-.4 1.500-1 .6.8 1 1.600 1 2.500a3 3 0 0 1-3 3z",
    marketplace: "M4 4h16l1 5a3 3 0 0 1-2 2.800V20H5v-8.200A3 3 0 0 1 3 9l1-5zm3 8v6h10v-6a3 3 0 0 1-2.500-1 3.300 3.300 0 0 1-5 0A3 3 0 0 1 7 12z",
    check: "M9 16.200 4.800 12l-1.400 1.400L9 19 21 7l-1.400-1.400z",
    x: "M19 6.400 17.600 5 12 10.600 6.400 5 5 6.400 10.600 12 5 17.600 6.400 19 12 13.400 17.600 19 19 17.600 13.400 12z",
    trash: "M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.500l-1-1h-5l-1 1H5v2h14V4z",
    shuffle: "M10.600 9.200 5.400 4 4 5.400l5.200 5.200 1.400-1.400zM14.500 4l2 2L4 18.600 5.400 20 18 7.500l2 2V4h-5.500zm.3 9.400-1.400 1.400 3.100 3.100L14.500 20H20v-5.500l-2 2-3.200-3.100z",
    fullscreen: "M7 14H5v5h5v-2H7v-3zM5 10h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z",
    lyrics: "M3 5h12v2H3V5zm0 4h12v2H3V9zm0 4h8v2H3v-2zm14-8h4v2h-2v9a3 3 0 1 1-2-2.800V5z",
    bookmark: "M17 3H7a2 2 0 0 0-2 2v16l7-3 7 3V5a2 2 0 0 0-2-2z",
    speed: "M20.400 8.600 19.200 10.400A8 8 0 0 1 18.900 18H5.100A8 8 0 0 1 15.600 6.900l1.800-1.200A10 10 0 0 0 3.300 19a2 2 0 0 0 1.800 1h13.800a2 2 0 0 0 1.700-1 10 10 0 0 0-.2-10.400zM10.600 15.400a2 2 0 0 0 2.800 0l5.700-8.500-8.500 5.700a2 2 0 0 0 0 2.800z",
    timer: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.200 3.200.8-1.300-4.500-2.700V7z",
    repeat: "M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z",
    play: "M8 5v14l11-7z", pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
    next: "M6 18l8.500-6L6 6v12zM16 6v12h2V6h-2z", back: "M6 6h2v12H6zm3.500 6 8.500 6V6z",
    grid: "M5 4h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm9 0h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 13h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1zm9 0h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z",
    puzzle: "M20.500 11H19V7a2 2 0 0 0-2-2h-4V3.500a2.500 2.500 0 0 0-5 0V5H4a2 2 0 0 0-2 2v3.800h1.500a2.700 2.700 0 0 1 0 5.400H2V20a2 2 0 0 0 2 2h3.800v-1.500a2.700 2.700 0 0 1 5.400 0V22H17a2 2 0 0 0 2-2v-4h1.500a2.500 2.500 0 0 0 0-5z",
  };
  function icon(input, size = 24) {
    const markup = SVGIcons[input] ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor"><path d="${SVGIcons[input]}"/></svg>` : input || "";
    const span = h("span", { className: "spicetube-icon" });
    span.innerHTML = html(markup);
    return span;
  }

  // ---- Internals: player element and redux store
  const mp = () => { const p = $("#movie_player"); return p?.getVideoData ? p : null; };
  const queueCtl = () => $("#queue")?.queue;
  const store = () => { const s = queueCtl()?.store; return s?.store || s; };
  const state = () => store()?.getState?.();
  const text = (t) => t?.runs?.map((r) => r.text).join("") || t?.simpleText || "";
  const renderers = (i) => {
    const w = i?.playlistPanelVideoWrapperRenderer;
    return w ? [w.primaryRenderer, ...(w.counterpart || []).map((c) => c.counterpartRenderer)].map((r) => r?.playlistPanelVideoRenderer).filter(Boolean)
      : [i?.playlistPanelVideoRenderer].filter(Boolean);
  };
  const thumb = (list) => list?.at(-1)?.url?.replace(/=w\d+-h\d+/, "=w800-h800");
  const isExplicit = (r) => !!r?.badges?.some((b) => /EXPLICIT/.test(b.musicInlineBadgeRenderer?.icon?.iconType));
  function trackFromRenderer(r) {
    // Byline is "Artist, Artist • Album • Year" for songs and "Artist • views • likes" for videos
    const runs = r.longBylineText?.runs || [];
    const page = (x) => x.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
    const artists = runs.filter((x) => page(x) === "MUSIC_PAGE_TYPE_ARTIST").map((x) => ({ name: x.text, uri: `ytmusic:artist:${x.navigationEndpoint.browseEndpoint.browseId}` }));
    const album = runs.find((x) => page(x) === "MUSIC_PAGE_TYPE_ALBUM")?.text || "";
    if (!artists.length) artists.push({ name: text(r.shortBylineText) || runs[0]?.text || "", uri: "" });
    const type = r.navigationEndpoint?.watchEndpoint?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType || "";
    return makeTrack({ id: r.videoId, title: text(r.title), artists, album, image: thumb(r.thumbnail?.thumbnails), type, explicit: isExplicit(r) });
  }
  const makeTrack = ({ id, title, artists, album, image, type, explicit, duration }) => ({
    id, uri: `ytmusic:track:${id}`, name: title, artists, album: { name: album },
    metadata: {
      title, artist_name: artists.map((a) => a.name).join(", "), album_title: album, image_url: image, duration,
      is_explicit: String(!!explicit), "media.type": /_ATV$|PODCAST/.test(type) || !type ? "audio" : "video", video_type: type,
    },
  });
  function currentTrack() {
    const p = mp(), vd = p?.getVideoData();
    if (!vd?.video_id) return null;
    const details = p.getPlayerResponse?.()?.videoDetails;
    const match = state()?.queue?.items?.flatMap(renderers).find((r) => r.videoId === vd.video_id);
    const t = match ? trackFromRenderer(match)
      : makeTrack({ id: vd.video_id, title: vd.title, artists: [{ name: (vd.author || "").replace(/ - Topic$/, ""), uri: "" }], album: "" });
    if (details?.videoId === vd.video_id) {
      t.metadata.image_url ||= thumb(details.thumbnail?.thumbnails);
      if (details.musicVideoType) {
        t.metadata.video_type = details.musicVideoType;
        t.metadata["media.type"] = /_ATV$|PODCAST/.test(details.musicVideoType) ? "audio" : "video";
      }
    }
    t.listed = !!match;
    if (!t.name) return null; // on page load the id is known before the title and artist are
    t.metadata.duration = Math.round(p.getDuration() * 1000);
    t.metadata.is_advertisement = String(!!state()?.player?.adPlaying);
    return t;
  }

  // ---- Player (times in ms, volume 0..1, same as Spicetify)
  const listeners = {};
  const REPEAT = ["NONE", "ALL", "ONE"];
  const clickControl = (cls, legacy) => ($(`ytmusic-miniplayer .ytmusicPlayerControls${cls}Button button`) || $(`ytmusic-app-layout>ytmusic-player-bar ${legacy}`))?.click();
  const likeButton = () => $("ytmusic-miniplayer like-button-view-model button") || $("ytmusic-app-layout>ytmusic-player-bar #button-shape-like button");
  const Player = {
    data: null, eventListeners: listeners,
    get origin() { return mp(); },
    addEventListener(type, cb) { (listeners[type] ??= []).push(cb); },
    removeEventListener(type, cb) { listeners[type] = (listeners[type] || []).filter((f) => f !== cb); },
    dispatchEvent(event) { for (const cb of [...(listeners[event.type] || [])]) guard(cb, event); return !event.defaultPrevented; },
    play: () => mp()?.playVideo(), pause: () => mp()?.pauseVideo(),
    isPlaying: () => [1, 3].includes(mp()?.getPlayerState()),
    togglePlay: () => (Player.isPlaying() ? Player.pause() : Player.play()),
    next: () => mp()?.nextVideo(), back: () => mp()?.previousVideo(),
    getDuration: () => (mp()?.getDuration() || 0) * 1000,
    getProgress: () => (mp()?.getCurrentTime() || 0) * 1000,
    getProgressPercent: () => (Player.getDuration() ? Player.getProgress() / Player.getDuration() : 0),
    seek: (p) => mp()?.seekTo((p >= 0 && p <= 1 && !(p === 1 && Number.isInteger(p)) ? p * Player.getDuration() : p) / 1000, true),
    skipForward: (ms = 15e3) => Player.seek(Math.min(Player.getProgress() + ms, Player.getDuration())),
    skipBack: (ms = 15e3) => Player.seek(Player.getProgress() < ms ? 0 : Player.getProgress() - ms),
    getVolume: () => (mp()?.getVolume() || 0) / 100,
    setVolume(v) {
      const n = Math.round(Math.min(1, Math.max(0, v)) * 100);
      mp()?.setVolume(n);
      if (n && mp()?.isMuted()) Player.setMute(false);
      store()?.dispatch({ type: "SET_VOLUME", payload: n }); // keeps YouTube Music's own slider in sync
    },
    increaseVolume: () => Player.setVolume(Player.getVolume() + 0.05), decreaseVolume: () => Player.setVolume(Player.getVolume() - 0.05),
    getMute: () => !!mp()?.isMuted(),
    setMute(b) { b ? mp()?.mute() : mp()?.unMute(); store()?.dispatch({ type: "SET_MUTED", payload: !!b }); },
    toggleMute: () => Player.setMute(!Player.getMute()),
    getShuffle: () => !!state()?.queue?.shuffleEnabled,
    toggleShuffle: () => queueCtl()?.shuffle(), setShuffle: (b) => { if (b !== Player.getShuffle()) Player.toggleShuffle(); },
    getRepeat: () => Math.max(0, REPEAT.indexOf(state()?.queue?.repeatMode)), // 0 off, 1 all, 2 one
    toggleRepeat: () => clickControl("Repeat", ".repeat"),
    async setRepeat(r) { for (let i = 0; i < 3 && Player.getRepeat() !== r; i++) { Player.toggleRepeat(); await sleep(80); } },
    getHeart: () => likeButton()?.getAttribute("aria-pressed") === "true",
    toggleHeart: () => likeButton()?.click(), setHeart: (b) => { if (b !== Player.getHeart()) Player.toggleHeart(); },
    getSpeed: () => mp()?.getPlaybackRate() || 1, setSpeed: (r) => mp()?.setPlaybackRate(r),
    playUri: async (uri) => Platform.History.push(`/watch?v=${uri.split(":").pop()}`),
    formatTime(ms) { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; },
  };

  // ---- Queue
  const Queue = {
    get track() { return Player.data?.item; },
    get index() { return state()?.queue?.selectedItemIndex ?? -1; },
    get items() { return (state()?.queue?.items || []).map((i) => renderers(i)[0]).map((r) => (r ? trackFromRenderer(r) : null)); },
    get nextTracks() { return Queue.items.slice(Queue.index + 1); },
    get prevTracks() { return Queue.items.slice(0, Math.max(0, Queue.index)); },
    move: (fromIndex, toIndex) => store()?.dispatch({ type: "MOVE_ITEM", payload: { fromIndex, toIndex } }),
    remove: (index) => store()?.dispatch({ type: "REMOVE_ITEM", payload: index }),
    jump: (index) => store()?.dispatch({ type: "SET_INDEX", payload: index }), // plays that song, without a request to YouTube first
  };
  const idsOf = (uris) => [uris].flat().map((u) => (u.uri || u).split(":").pop());
  /** Resolves to the ids that were added. YouTube refuses a whole list when one song in it is unavailable, so then each half is asked for by itself. */
  async function addToQueue(uris, { next = false } = {}) {
    const q = state().queue;
    const get = (videoIds) => $("ytmusic-app").networkManager.fetch("/music/get_queue", {
      queueContextParams: q.queueContextParams, videoIds,
      queueInsertPosition: next ? "INSERT_AFTER_CURRENT_VIDEO" : "INSERT_AT_END",
    }).then((r) => ({ ids: videoIds, items: r.queueDatas.map((d) => d.content) }), async (e) => {
      if (e?.error?.code !== 404) throw e;
      if (videoIds.length < 2) return { ids: [], items: [] };
      const half = videoIds.length >> 1, [a, b] = await Promise.all([get(videoIds.slice(0, half)), get(videoIds.slice(half))]);
      return { ids: [...a.ids, ...b.ids], items: [...a.items, ...b.items] };
    });
    const { ids, items } = await get(idsOf(uris));
    if (!items.length) throw Error("This song isn't available.");
    const cur = state().queue;
    store().dispatch({ type: "ADD_ITEMS", payload: {
      nextQueueItemId: cur.nextQueueItemId, index: next ? cur.selectedItemIndex + 1 : cur.items.length,
      items, shuffleEnabled: false, shouldAssignIds: true,
    } });
    return ids;
  }
  async function removeFromQueue(uris) {
    const ids = new Set(idsOf(uris));
    for (let i = Queue.items.length - 1; i > Queue.index; i--) if (ids.has(Queue.items[i]?.id)) Queue.remove(i);
  }

  // ---- Platform.History
  const navListeners = new Set();
  const Platform = {
    History: {
      get location() { return { pathname: location.pathname, search: location.search }; },
      push(path) {
        const u = new URL(path, location.origin), app = $("ytmusic-app");
        const v = u.searchParams.get("v"), browse = u.pathname.match(/^\/(?:browse|channel)\/(.+)/);
        const pages = { "/": "FEmusic_home", "/explore": "FEmusic_explore", "/library": "FEmusic_library_landing", "/history": "FEmusic_history" };
        const ep = u.pathname === "/watch" && v ? { watchEndpoint: { videoId: v, playlistId: u.searchParams.get("list") || undefined } }
          : u.pathname === "/playlist" && u.searchParams.get("list") ? { browseEndpoint: { browseId: `VL${u.searchParams.get("list")}` } } // without loading the page again, which stops the music
          : u.pathname === "/search" && u.searchParams.get("q") ? { searchEndpoint: { query: u.searchParams.get("q") } }
            : browse || pages[u.pathname] ? { browseEndpoint: { browseId: browse?.[1] || pages[u.pathname] } } : null;
        if (ep && app?.handleNavigationEndpoint) app.dispatchEvent(new CustomEvent("yt-navigate", { bubbles: true, composed: true, detail: { endpoint: ep } }));
        else if (u.pathname === "/search") focusSearch();
        else location.assign(u);
      },
      replace: (p) => Platform.History.push(p), goBack: () => history.back(), goForward: () => history.forward(),
      listen(cb) { navListeners.add(cb); return () => navListeners.delete(cb); },
    },
  };
  const focusSearch = () => { $("ytmusic-search-box .search-button button")?.click(); $("ytmusic-search-box input")?.focus(); };

  // ---- LocalStorage (namespaced so extensions cannot clobber YouTube's keys)
  const LocalStorage = {
    get: (k) => localStorage.getItem(`spicetube:${k}`),
    set: (k, v) => localStorage.setItem(`spicetube:${k}`, v),
    remove: (k) => localStorage.removeItem(`spicetube:${k}`),
  };

  // ---- Keyboard / Mousetrap-style binding: "ctrl+left", "shift+h", "/", "g g"
  const binds = new Map();
  let lastKey = "", lastAt = 0;
  const KEYS = { arrowleft: "left", arrowright: "right", arrowup: "up", arrowdown: "down", escape: "esc", " ": "space" };
  const norm = (c) => { const p = c.toLowerCase().split("+"), key = p.pop(); return [...p.sort(), key].join("+"); };
  addEventListener("keydown", (e) => {
    const t = e.composedPath()[0];
    if (t?.isContentEditable || /^(input|textarea|select)$/i.test(t?.tagName) && t.type !== "range") return;
    const raw = e.key.toLowerCase();
    if (["shift", "control", "alt", "meta"].includes(raw)) return;
    const key = KEYS[raw] || (e.shiftKey && /^Key/.test(e.code) ? e.code.slice(3).toLowerCase() : raw);
    const mods = [e.altKey && "alt", e.ctrlKey && "ctrl", e.metaKey && "meta", e.shiftKey && /^(Key|Arrow|Page|Tab)/.test(e.code) && "shift"].filter(Boolean);
    const combo = [...mods, key].join("+");
    const seq = Date.now() - lastAt < 800 ? `${lastKey} ${combo}` : "";
    lastKey = combo; lastAt = Date.now();
    const cb = binds.get(seq) || binds.get(combo);
    // Stop here so YouTube Music's own hotkey for the same key doesn't fire too
    if (cb) { e.preventDefault(); e.stopImmediatePropagation(); guard(cb, e); }
  }, true);
  const Keyboard = {
    registerShortcut: (keys, cb) => [keys].flat().forEach((k) => binds.set(k.split(" ").map(norm).join(" "), cb)),
    _deregisterShortcut: (keys) => [keys].flat().forEach((k) => binds.delete(k.split(" ").map(norm).join(" "))),
  };
  Keyboard.registerImportantShortcut = Keyboard.registerShortcut;
  const Mousetrap = { bind: Keyboard.registerShortcut, unbind: Keyboard._deregisterShortcut };

  // ---- Motion. Things appear with the CSS animation "spicetube-in" and leave faster than they came. Only opacity and transform move,
  // which the graphics chip does without laying out or painting the page again.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function leave(el) {
    if (!el) return;
    el.inert = true; el.style.pointerEvents = "none"; // no longer found by $(), so another can open right away
    if (still.matches || document.hidden || document.documentElement.classList.contains("spicetube-lite")) return el.remove();
    el.style.animation = "spicetube-out .09s ease-out forwards"; // not el.animate(): YouTube Music replaces that with its own slower one
    setTimeout(() => el.remove(), 90);
  }

  // ---- Notifications and modal
  function showNotification(msg, isError = false, ms = 3000) {
    const old = $(".spicetube-toast");
    const t = h("div", { className: `spicetube-toast${isError ? " error" : ""}${old ? " spicetube-swap" : ""}`, role: "status" }, String(msg));
    old?.remove();
    document.body.append(t);
    setTimeout(() => { if (t.isConnected) leave(t); }, ms);
  }
  const PopupModal = {
    display({ title, content, isLarge = false }) {
      const old = $(".spicetube-overlay"); // the same window drawn again shouldn't animate again
      const body = h("div", { className: "spicetube-modal-body" });
      if (typeof content === "string") body.innerHTML = html(content); else body.append(content);
      const box = h("div", { className: `spicetube-modal${isLarge ? " large" : ""}`, role: "dialog", ariaModal: "true", ariaLabel: title, tabIndex: -1 },
        h("header", {}, h("h1", {}, title), h("button", { className: "spicetube-round", ariaLabel: "Close", onclick: () => PopupModal.hide() }, icon("x", 20))), body);
      const wrap = h("div", { className: `spicetube-overlay${old ? " spicetube-swap" : ""}`, onmousedown: (e) => { if (e.target === wrap) PopupModal.hide(); } }, box);
      old?.remove();
      document.body.append(wrap);
      box.focus();
    },
    hide: () => leave($(".spicetube-overlay")),
  };
  // ---- Settings for extensions. Shown by the gear in the Marketplace, and by right-clicking a button given to Settings.attach().
  // fields: { key, label, type: "toggle" | "range" | "select", value: the default, min, max, step, unit, options: { value: label } }
  const settings = new Map();
  const Settings = {
    /** Returns the values as a live object. onChange(values) runs after each change. */
    register(id, { title, fields, onChange = () => {} }) {
      let saved = {};
      try { saved = JSON.parse(LocalStorage.get(`settings:${id}`)) || {}; } catch { /* unreadable: use the defaults */ }
      const ok = (f, v) => (f.type === "select" ? Object.hasOwn(f.options, v) : typeof v === typeof f.value) && (f.type !== "range" || (v >= f.min && v <= f.max));
      const values = Object.fromEntries(fields.map((f) => [f.key, ok(f, saved[f.key]) ? saved[f.key] : f.value]));
      settings.set(id, { title, fields, values, onChange });
      return values;
    },
    has: (id) => settings.has(id),
    attach(el, id) { el.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); Settings.open(id); }; el.title += " (right-click for settings)"; },
    open(id) {
      const { title, fields, values, onChange } = settings.get(id);
      const set = (k, v) => { values[k] = v; LocalStorage.set(`settings:${id}`, JSON.stringify(values)); guard(onChange, values); };
      const control = (f) => {
        if (f.type === "toggle") return h("input", { type: "checkbox", checked: values[f.key], ariaLabel: f.label, onchange: (e) => set(f.key, e.target.checked) });
        if (f.type === "select") return h("select", { ariaLabel: f.label, onchange: (e) => set(f.key, e.target.value) }, Object.entries(f.options).map(([v, l]) => h("option", { value: v, selected: v === values[f.key] }, l)));
        const out = h("output", {}, `${values[f.key]}${f.unit || ""}`);
        return h("span", {}, h("input", { type: "range", min: f.min, max: f.max, step: f.step || 1, value: values[f.key], ariaLabel: f.label, oninput: (e) => { out.textContent = `${e.target.value}${f.unit || ""}`; set(f.key, +e.target.value); } }), out);
      };
      PopupModal.display({ title, content: h("div", { className: "spicetube-settings" }, fields.map((f) => h("label", {}, h("span", {}, f.label), control(f))),
        h("button", { type: "button", className: "spicetube-btn", onclick: () => { for (const f of fields) values[f.key] = f.value; LocalStorage.remove(`settings:${id}`); guard(onChange, values); Settings.open(id); } }, "Use defaults")) });
    },
  };
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if ($(".spicetube-overlay")) { PopupModal.hide(); e.stopPropagation(); }
    else if ($(".spicetube-menu:not([inert])")) { closeMenu(); e.stopPropagation(); }
    else if (activeApp) { CustomApp.close(); e.stopPropagation(); }
  }, true);

  // ---- Buttons. YouTube Music can re-render its bars, so mounts are re-checked on every tick.
  const topbar = new Set(), playbar = new Set(), widgets = new Set();
  class BaseButton {
    constructor(label, iconName, onClick = () => {}, disabled = false, active = false) {
      this.element = h("button", { className: "spicetube-btn", type: "button" });
      Object.assign(this, { label, icon: iconName, onClick, disabled, active });
      this.element.onclick = (e) => { e.stopPropagation(); guard(this.onClick, this, e); };
    }
    get label() { return this._label; } set label(v) { this._label = v; this.element.title = v; this.element.ariaLabel = v; }
    get icon() { return this._icon; } set icon(v) { this._icon = v; this.element.replaceChildren(icon(v, 20)); }
    get disabled() { return this.element.disabled; } set disabled(v) { this.element.disabled = !!v; }
    get active() { return this._active; } set active(v) { this._active = !!v; this.element.classList.toggle("active", this._active); }
  }
  const buttonClass = (set) => class extends BaseButton {
    constructor(label, ic, onClick, disabled, active, registerOnCreate = true) { super(label, ic, onClick, disabled, active); if (registerOnCreate) this.register(); }
    register() { set.add(this.element); mountAll(); }
    deregister() { set.delete(this.element); this.element.remove(); }
  };
  const Topbar = { Button: buttonClass(topbar) };
  const Playbar = { Button: buttonClass(playbar), Widget: buttonClass(widgets) };
  function mountInto(parent, cls, set, prepend) {
    if (!parent || !set.size) return;
    let box = [...parent.children].find((c) => c.classList.contains(cls));
    if (!box) { box = h("div", { className: `spicetube-buttons ${cls}` }); prepend ? parent.prepend(box) : parent.append(box); }
    for (const el of set) if (el.parentNode !== box) box.append(el);
  }
  // Extension buttons that don't fit in the player bar fold into one button, which opens them in a tray above the bar
  const root = document.documentElement, wide = (list) => list.reduce((n, c) => n + (c.offsetWidth ? c.offsetWidth + 4 : 0), 0);
  const tray = (on) => { root.classList.toggle("spicetube-tray", on); const open = String(root.classList.contains("spicetube-tray")); if (tools.ariaExpanded !== open) tools.ariaExpanded = open; };
  const tools = h("button", { type: "button", className: "spicetube-btn spicetube-tools", title: "Extension buttons", ariaLabel: "Extension buttons", ariaExpanded: "false", onclick: (e) => { e.stopPropagation(); tray(); } }, icon("grid", 20));
  addEventListener("pointerdown", (e) => { if (!e.target.closest?.(".spicetube-playbar, .spicetube-tools, .spicetube-overlay")) tray(false); }, true);
  function fold() {
    const fresh = $("ytmusic-miniplayer"), bar = fresh || $("ytmusic-app-layout>ytmusic-player-bar"), strip = bar && $(".spicetube-playbar", bar), right = strip?.parentNode;
    if (!right) return;
    if (tools.parentNode !== right) strip.after(tools);
    strip.onclick ||= (e) => e.stopPropagation(); // clicks on the bar itself open the now playing page
    const buttons = wide([...strip.children]), others = wide([...right.children].filter((c) => c !== strip && c !== tools));
    let on;
    if (Spicetube._fold) on = Spicetube._fold(buttons, others); // Spotify Player Bar has its own layout
    else if (fresh) on = bar.clientWidth / 2 - 24 - ($(".ytMusicMiniPlayerMiddleSection", bar)?.offsetWidth || 0) / 2 < buttons + others;
    else on = bar.clientWidth - wide([...($(".left-controls", bar)?.children || [])]) - wide([...right.parentNode.children].filter((c) => c !== right)) - buttons - others < 400; // room for the song
    on = buttons > 0 && on;
    root.classList.toggle("spicetube-fold", on);
    if (!on) tray(false);
  }
  let folding = 0;
  addEventListener("resize", () => { folding ||= requestAnimationFrame(() => { folding = 0; guard(fold); }); });

  function mountAll() {
    mountInto($("ytmusic-nav-bar #right-content"), "spicetube-topbar", topbar, true);
    mountInto($("ytmusic-miniplayer .ytMusicMiniPlayerRightSection") || $("ytmusic-app-layout>ytmusic-player-bar .right-controls-buttons"), "spicetube-playbar", playbar, true);
    mountInto($("ytmusic-miniplayer .ytMusicMiniPlayerLeftSection") || $("ytmusic-app-layout>ytmusic-player-bar .middle-controls"), "spicetube-widgets", widgets, false);
    // Our buttons make the right side wider than YouTube Music expects, so the open search box has to stop before them
    const box = $("ytmusic-nav-bar ytmusic-search-box"), right = $("ytmusic-nav-bar #right-content");
    if (box && right) {
      const room = Math.floor(right.getBoundingClientRect().left - box.getBoundingClientRect().left - 8), max = topbar.size && room >= 160 && room < 480 ? `${room}px` : "";
      if (box.style.maxWidth !== max) box.style.maxWidth = max;
    }
    placeFlame();
  }

  // ---- The flame button, in the bottom left corner just above the player bar. It opens everything Spicetube adds.
  const barTop = () => { const bar = $("ytmusic-miniplayer") || $("ytmusic-app-layout>ytmusic-player-bar"), r = bar?.getBoundingClientRect(); return r?.height && r.top < innerHeight && getComputedStyle(bar).visibility !== "hidden" ? r.top : innerHeight; };
  const flame = h("button", { type: "button", className: "spicetube-flame", title: "Spicetube", ariaLabel: "Spicetube", ariaHasPopup: "menu", ariaExpanded: "false", onclick: () => openMenu(flame) }, icon("spice", 28));
  // What the page looks like now, as classes. CSS could ask with body:has(...), but then Chrome rechecks the whole page after every change, which doubled the time a long playlist takes to open.
  function markPage() {
    const layout = $("ytmusic-app-layout"), is = (a) => !!layout?.hasAttribute(a);
    for (const c of ["spicetube-app", "fad"]) root.classList.toggle(`${c}-open`, !!$(`.${c}`));
    flame.classList.toggle("up", is("player-page-open") && is("is-mweb-modernization-enabled"));
    flame.classList.toggle("away", is("player-fullscreened"));
  }
  function placeFlame() {
    markPage();
    const bottom = `${innerHeight - barTop() + 12}px`;
    if (flame.style.bottom !== bottom) { flame.style.bottom = bottom; root.style.setProperty("--spicetube-flame", bottom); }
    if (!flame.isConnected) document.body.append(flame);
  }
  addEventListener("resize", () => { if (flame.isConnected) placeFlame(); });

  // ---- Menu: entries in the flame button's menu (Spicetify puts these in the profile menu)
  const menuItems = new Set();
  const Menu = {
    Item: class {
      constructor(name, isEnabled, onClick) { Object.assign(this, { name, isEnabled, onClick }); }
      setName(n) { this.name = n; } setState(s) { this.isEnabled = s; }
      register() { menuItems.add(this); } deregister() { menuItems.delete(this); }
    },
  };
  const closeMenu = () => { flame.ariaExpanded = "false"; const menu = $(".spicetube-menu:not([inert])"); if (menu) leave(menu); };
  function openMenu(anchor) {
    if ($(".spicetube-menu:not([inert])")) return closeMenu();
    const row = (label, ic, fn) => h("button", { role: "menuitem", onclick: () => { closeMenu(); guard(fn); } }, ic ? icon(ic, 18) : h("span", { className: "spicetube-icon" }), label);
    // In very narrow windows YouTube Music hides that part of the player bar, so its buttons stay reachable from here
    const clipped = !currentTrack() || $(".spicetube-playbar")?.offsetWidth ? [] : [...playbar].filter((b) => !/lyrics/i.test(b.title));
    // Lyrics belong to the song that plays, so they open from the player bar only
    const menu = h("div", { className: "spicetube-menu", role: "menu" },
      [...apps.values()].filter((a) => a.id !== "lyrics").map((a) => row(a.name, a.icon, () => CustomApp.open(a.id))),
      clipped.length ? h("hr") : null,
      clipped.map((b) => row(b.title, "", () => b.click())),
      menuItems.size ? h("hr") : null,
      [...menuItems].map((i) => row(i.name, i.isEnabled ? "check" : "", () => i.onClick(i))));
    const r = anchor.getBoundingClientRect();
    menu.style.left = `${r.right + 4}px`; menu.style.bottom = `${innerHeight - r.top + 4}px`;
    [...menu.children].forEach((c, i) => c.style.setProperty("--i", i));
    document.body.append(menu); flame.ariaExpanded = "true";
    setTimeout(() => addEventListener("pointerdown", function off(e) {
      if (!menu.contains(e.target)) { if (!anchor.contains(e.target) && menu.isConnected && !menu.inert) closeMenu(); removeEventListener("pointerdown", off, true); }
    }, true));
  }

  // ---- ContextMenu: adds entries to YouTube Music's own right-click / three-dot menus
  const ctxItems = new Set();
  let ctxTarget = null;
  const ROW = "ytmusic-responsive-list-item-renderer, ytmusic-player-queue-item, ytmusic-two-row-item-renderer, ytmusic-miniplayer, ytmusic-player-bar";
  function trackFromRow(row) {
    if (!row || row.matches("ytmusic-miniplayer, ytmusic-player-bar")) return Player.data?.item || null;
    const d = row.data || row.__data?.data;
    if (!d) return null;
    if (d.videoId) return trackFromRenderer(d);
    const watch = d.navigationEndpoint?.watchEndpoint || d.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint;
    const id = d.playlistItemData?.videoId || watch?.videoId;
    if (!id) return null;
    const cols = (d.flexColumns || []).map((c) => c.musicResponsiveListItemFlexColumnRenderer?.text);
    const byline = cols[1]?.runs || d.subtitle?.runs || [];
    const artists = byline.filter((r) => /^UC/.test(r.navigationEndpoint?.browseEndpoint?.browseId)).map((r) => ({ name: r.text, uri: `ytmusic:artist:${r.navigationEndpoint.browseEndpoint.browseId}` }));
    return makeTrack({ id, title: text(cols[0] || d.title), artists: artists.length ? artists : [{ name: byline[0]?.text || "", uri: "" }], album: "", type: watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType, explicit: isExplicit(d) });
  }
  const remember = (e) => {
    if (e.target.closest?.("ytmusic-menu-popup-renderer")) return;
    ctxTarget = e.target.closest?.(ROW) || null;
    for (const i of document.querySelectorAll(".spicetube-ctx")) i.remove();
  };
  addEventListener("pointerdown", remember, true);
  addEventListener("contextmenu", remember, true);
  function mountContextMenu() {
    const list = $("ytmusic-popup-container ytmusic-menu-popup-renderer #items");
    if (!list?.offsetHeight || list.querySelector(".spicetube-ctx") || !ctxItems.size) return;
    const track = trackFromRow(ctxTarget);
    if (!track) return;
    // Added at the top because long menus scroll
    for (const item of [...ctxItems].reverse()) {
      if (!guard(item.shouldAdd, [track.uri], track)) continue;
      list.prepend(h("div", { className: "spicetube-ctx", role: "menuitem", tabIndex: 0, onclick: (e) => {
        e.stopPropagation();
        document.body.click();
        $("tp-yt-iron-dropdown:has(ytmusic-menu-popup-renderer)")?.close?.();
        guard(item.onClick, [track.uri], track);
      } }, icon(item.icon || "puzzle", 22), item.name));
    }
    dispatchEvent(new Event("resize")); // let the popup reposition around its new height
  }
  const ContextMenu = {
    Item: class {
      constructor(name, onClick, shouldAdd = () => true, iconName) { Object.assign(this, { name, onClick, shouldAdd, icon: iconName }); }
      register() { ctxItems.add(this); } deregister() { ctxItems.delete(this); }
    },
  };

  // ---- CustomApp: a full page, opened from the flame menu
  const apps = new Map();
  let activeApp = null;
  const CustomApp = {
    register({ id, name, icon: ic = "puzzle", render }) {
      apps.set(id, { id, name, icon: ic, render });
    },
    open(id) {
      CustomApp.close();
      const app = apps.get(id);
      const page = h("div", { className: "spicetube-app" });
      const place = () => {
        const nav = $("ytmusic-nav-bar");
        const guide = $("#guide-wrapper")?.getBoundingClientRect(), mini = $("#mini-guide")?.getBoundingClientRect();
        page.style.left = `${Math.max(guide?.right || 0, mini?.right || 0)}px`;
        page.style.top = `${nav?.offsetHeight || 64}px`;
        page.style.bottom = `${innerHeight - barTop()}px`;
      };
      place();
      const timer = setInterval(place, 300); addEventListener("resize", place);
      document.body.append(page);
      activeApp = { page, timer, place, app, url: location.href };
      guard(app.render, page);
    },
    close() {
      if (!activeApp) return;
      clearInterval(activeApp.timer); removeEventListener("resize", activeApp.place);
      activeApp.page.remove();
      activeApp = null;
    },
  };
  addEventListener("click", (e) => { if (activeApp && e.target.closest?.("ytmusic-guide-entry-renderer, ytmusic-logo, ytmusic-search-box")) CustomApp.close(); }, true);

  // ---- Bridge to the service worker
  const pending = new Map();
  let reqId = 0;
  addEventListener("message", (e) => {
    if (e.source !== window || e.data?.spicetube !== "res") return;
    pending.get(e.data.id)?.(e.data.res); pending.delete(e.data.id);
  });
  let account = ""; // which YouTube Music account this is, as a code that says nothing about the person. Empty when signed out
  async function findAccount() {
    const get = (k) => window.ytcfg?.get?.(k);
    let tries = 0;
    await waitFor(() => get("LOGGED_IN") !== undefined || ++tries > 200, 25);
    if (!get("LOGGED_IN")) return;
    const id = get("DATASYNC_ID") || `${get("DELEGATED_SESSION_ID") || ""}|${get("SESSION_INDEX") || 0}`;
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)));
    account = [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
    // The settings of extensions change with it. They're stored in the page, so extensions can read them right away.
    const was = LocalStorage.get("account"), mine = LocalStorage.get(`account:${account}`);
    if (was === account) return;
    const keys = Object.keys(localStorage).filter((k) => k.startsWith("spicetube:settings:"));
    if (was) LocalStorage.set(`account:${was}`, JSON.stringify(Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)]))));
    if (mine) { keys.forEach((k) => localStorage.removeItem(k)); for (const [k, v] of Object.entries(JSON.parse(mine))) localStorage.setItem(k, v); }
    LocalStorage.set("account", account);
  }
  const call = (op, args) => new Promise((resolve, reject) => {
    const id = ++reqId;
    pending.set(id, (r) => (r?.error ? reject(Error(r.error)) : resolve(r)));
    postMessage({ spicetube: "req", id, op, args, account }, location.origin);
  });
  const loaded = {}; // extension id -> error | null, for this page load
  // Runs extensions, all in one go because each trip to the service worker takes time. Syntax errors only surface as window errors, so listen for them.
  async function runSome(ids) {
    const syntax = [];
    const onError = (e) => { if (e.error instanceof SyntaxError || /^Uncaught SyntaxError/.test(e.message)) syntax.push([e.filename, e.message]); };
    addEventListener("error", onError);
    try {
      const res = await call("run", { ids });
      for (const id of ids) if (id in res) loaded[id] = res[id] || syntax.find(([file]) => ids.length === 1 || file.endsWith(`/${id}`))?.[1] || null;
    } catch (e) { for (const id of ids) loaded[id] = e.message; }
    removeEventListener("error", onError);
  }
  async function runExtensions(id) {
    const ids = (id ? [id] : (Spicetube.Config.items || []).filter((i) => i.type === "extension" && i.enabled).map((i) => i.id)).filter((i) => !(i in loaded) || loaded[i]);
    const built = ids.filter((i) => !i.startsWith("app:")); // code added in the app can fail in more ways, so it runs one at a time
    if (built.length) await runSome(built);
    for (const i of ids) if (i.startsWith("app:")) await runSome([i]);
    return loaded;
  }

  // ---- Events
  const once = () => { let done = false; const cbs = []; return { on: (cb) => (done ? cb() : cbs.push(cb)), fire: () => { done = true; cbs.splice(0).forEach((c) => guard(c)); } }; };
  const Events = { webpackLoaded: once(), platformLoaded: once() };

  const Spicetube = window.Spicetube = {
    Player, Queue, addToQueue, removeFromQueue, Platform, LocalStorage, Keyboard, Mousetrap, showNotification, PopupModal, Settings,
    Topbar, Playbar, Menu, ContextMenu, CustomApp, SVGIcons, Events, Config: {}, $, html, h, icon, waitFor,
    _call: call, _run: runExtensions, _loaded: loaded, _openMenu: openMenu, _updates: () => {},
  };
  // Lets simple, vanilla-JS Spicetify extensions run unmodified. There is no React/GraphQL/Cosmos here.
  window.Spicetify ??= Spicetube;

  // ---- Main tick: diff player state into Spicetify-style events
  const emit = (type, data) => { const ev = new Event(type); ev.data = data; Player.dispatchEvent(ev); };
  let lastId = null, nextId = null, nextAt = 0, lastPaused = null, lastUrl = location.href;
  // One rule in YouTube's CSS, for the volume button of the normal YouTube player, asks "does it have a child with this style attribute?".
  // It makes Chrome recheck much of the page (about 9 ms) every time anything sets an inline style, such as a progress bar. YouTube Music has no such button, so the rule does nothing here.
  const seenSheets = new WeakSet();
  let sheetCount = 0;
  function dropSlowRule() {
    if (document.styleSheets.length === sheetCount || $(".ytp-volume-area")) return;
    sheetCount = document.styleSheets.length;
    for (const sheet of document.styleSheets) {
      if (seenSheets.has(sheet)) continue;
      let rules;
      try { rules = sheet.cssRules; } catch { continue; } // from another site, or still loading
      if (rules.length) seenSheets.add(sheet);
      for (let i = rules.length - 1; i >= 0; i--) {
        const s = rules[i].selectorText;
        if (/\.ytp-volume-area:has\([^)]*\[style/.test(s)) sheet.deleteRule(i);
        else if (s?.includes("body:has(")) rules[i].selectorText = s.replace(/body:has\(\s*>?\s*\.(spicetube-app|fad)\)/g, "body:is(html.$1-open>body)"); // Glass, Popup Lyrics and Spotify Player Bar: same meaning, see markPage
      }
    }
  }
  function tick() {
    if (!document.hidden) guard(dropSlowRule);
    if (!document.hidden) { mountAll(); fold(); mountContextMenu(); } // nobody can see these while the window is hidden
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (activeApp && !location.pathname.startsWith("/watch")) CustomApp.close();
      navListeners.forEach((cb) => guard(cb, Platform.History.location));
    }
    const item = currentTrack();
    if (!item) return;
    const isPaused = !Player.isPlaying();
    Player.data = { item, isPaused, duration: item.metadata.duration, positionAsOfTimestamp: Player.getProgress(), timestamp: Date.now() };
    if (item.metadata.is_advertisement === "true") return; // the song hasn't started yet
    // A song that was opened directly plays before the queue says who made it and whether it is explicit. Wait for that, but not forever.
    if (item.id !== nextId) { nextId = item.id; nextAt = Date.now(); }
    if (item.id !== lastId && !item.listed && Date.now() - nextAt < 2000) return;
    if (item.id !== lastId) { lastId = item.id; emit("songchange", Player.data); }
    if (isPaused !== lastPaused) { lastPaused = isPaused; emit("onplaypause", Player.data); }
    if (!isPaused) emit("onprogress", Player.getProgress());
  }

  const CSS = `
  :root{--spicetube-ease:cubic-bezier(.22,1,.36,1)} /* starts fast, settles gently */
  @keyframes spicetube-in{from{opacity:0;transform:var(--from,none)}}
  @keyframes spicetube-out{to{opacity:0}}
  @keyframes spicetube-pop{35%{scale:1.3}70%{scale:.94}}
  .spicetube-btn.spicetube-pop{animation:spicetube-pop .26s ease-out}
  .spicetube-menu{--from:scale(.6);transform-origin:bottom left;animation:spicetube-in .22s var(--spicetube-ease)}
  .spicetube-menu>*{--from:translateY(8px);animation:spicetube-in .2s calc(40ms + var(--i,0)*30ms) var(--spicetube-ease) backwards}
  @keyframes spicetube-flicker{25%{transform:scale(1.08,.94) rotate(-4deg)}50%{transform:scale(.94,1.12) rotate(3deg)}75%{transform:scale(1.05,.97) rotate(-2deg)}}
  /* The flame flickers when it arrives, under the mouse and while its menu is open. It rests otherwise, because an animation that never stops redraws the page all day. */
  .spicetube-flame{all:unset;box-sizing:border-box;position:fixed;left:12px;z-index:6;display:flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:var(--spice-card,#282828);color:var(--spice-button,#f03);box-shadow:0 4px 16px rgba(0,0,0,.45);cursor:pointer;--from:scale(0);animation:spicetube-in .4s cubic-bezier(.34,1.56,.64,1);transition:scale .2s var(--spicetube-ease)}
  .spicetube-flame svg{transform-origin:50% 90%;animation:spicetube-flicker .7s ease-in-out 3}
  .spicetube-flame:is(:hover,[aria-expanded=true]){scale:1.1}.spicetube-flame:is(:hover,[aria-expanded=true]) svg{animation:spicetube-flicker .7s ease-in-out infinite}.spicetube-flame:active{scale:.94}
  #guide ytmusic-guide-renderer{padding-bottom:calc(var(--spicetube-flame,0px) + 60px)!important} /* the playlists in the sidebar end above the flame */
  .spicetube-flame.up{margin-bottom:44px} /* above the tabs of the narrow now playing page */
  html:fullscreen .spicetube-flame,.spicetube-flame.away{display:none}
  .spicetube-overlay{--from:none;animation:spicetube-in .15s ease-out}.spicetube-modal{--from:scale(.96);animation:spicetube-in .2s var(--spicetube-ease)}
  .spicetube-toast{--from:translate(-50%,12px);animation:spicetube-in .2s var(--spicetube-ease)}
  .spicetube-app{--from:none;animation:spicetube-in .14s ease-out}
  html.spicetube-fold.spicetube-tray .spicetube-playbar{--from:scale(.92);transform-origin:bottom right;animation:spicetube-in .15s var(--spicetube-ease)}
  .spicetube-swap,.spicetube-swap>.spicetube-modal{animation:none!important}
  :is(.spicetube-btn,.spicetube-round,.spicetube-modal button,.spicetube-app button):not([role=switch]){transition:transform .12s var(--spicetube-ease)}:is(.spicetube-btn,.spicetube-round,.spicetube-modal button,.spicetube-app button):not([role=switch]):active{transform:scale(.94)}
  /* YouTube Music leaves a loading circle turning inside the closed now playing page. Nobody sees it, but it redraws the page 60 times a second. */
  ytmusic-app-layout:not([player-page-open]) ytmusic-player-page tp-yt-paper-spinner-lite :is(div,#spinnerContainer){animation-play-state:paused!important}
  /* YouTube Music's own menus and pages just pop in. A short fade makes them feel calmer without making anyone wait. */
  ytmusic-menu-popup-renderer{animation:spicetube-in .12s ease-out}ytmusic-browse-response,ytmusic-search-page{animation:spicetube-in .16s ease-out}
  html.spicetube-lite :is(.spicetube-btn.spicetube-pop,.plf-in,.lyr,.qs,.sm-card,.spicetube-menu,.spicetube-menu>*,.spicetube-flame,.spicetube-flame svg,.spicetube-overlay,.spicetube-modal,.spicetube-toast,.spicetube-app,.spicetube-playbar,ytmusic-menu-popup-renderer,ytmusic-browse-response,ytmusic-search-page){animation:none!important}
  @media (prefers-reduced-motion:reduce){:is(.spicetube-btn.spicetube-pop,.plf-in,.lyr,.qs,.sm-card,.spicetube-menu,.spicetube-menu>*,.spicetube-flame,.spicetube-flame svg,.spicetube-overlay,.spicetube-modal,.spicetube-toast,.spicetube-app,.spicetube-playbar,ytmusic-menu-popup-renderer,ytmusic-browse-response,ytmusic-search-page){animation:none!important}}
  .spicetube-icon{display:inline-flex;min-width:18px;align-items:center;justify-content:center}
  .spicetube-buttons{display:inline-flex;align-items:center;gap:4px;flex:none}
  .spicetube-topbar{margin-right:8px}.spicetube-playbar{margin-right:8px;gap:0;flex:0 1 auto;min-width:0;overflow-x:auto;scrollbar-width:none}.spicetube-playbar .spicetube-btn{flex:none}
  html:not(.spicetube-fold) .spicetube-tools{display:none}.spicetube-tools{flex:none}html.spicetube-tray .spicetube-tools{background:rgba(var(--spice-rgb-text,255,255,255),.12)}
  html.spicetube-fold .spicetube-playbar{position:absolute;right:16px;bottom:78px;width:max-content;max-width:90vw;box-sizing:border-box;margin:0;padding:6px;border-radius:12px;background:var(--spice-card,#282828);box-shadow:0 8px 32px rgba(0,0,0,.5);cursor:default}
  html.spicetube-fold:not(.spicetube-tray) .spicetube-playbar{visibility:hidden}
  /* YouTube Music sets both sides of its older bar to the width it measured before the buttons folded, which can leave no room for the title */
  @media (min-width:616px){html:not(.spb) ytmusic-app-layout>ytmusic-player-bar:has(.spicetube-playbar){grid-template-columns:minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr)!important}
  html:not(.spb) ytmusic-app-layout>ytmusic-player-bar:has(.spicetube-playbar) :is(.left-controls,.right-controls){width:auto!important}html:not(.spb) ytmusic-app-layout>ytmusic-player-bar:has(.spicetube-playbar) .right-controls{justify-content:flex-end}}
  /* YouTube Music hides both bars in very narrow windows and doesn't show them again when the window grows */
  html:not(:fullscreen) ytmusic-app-layout[player-visible]:not([is-mweb-modernization-enabled],[player-fullscreened])>:is(ytmusic-nav-bar,ytmusic-player-bar){visibility:visible!important}
  html.spicetube-tray :is(ytmusic-miniplayer,ytmusic-player-bar){z-index:10000!important}
  .ytMusicMiniPlayerRightSection{min-width:0}.ytMusicMiniPlayerRightSection>:not(.spicetube-buttons){flex:none}.spicetube-widgets{margin-left:8px}
  .spicetube-btn,.spicetube-round{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:32px;height:32px;padding:0 6px;border-radius:16px;color:var(--spice-text,#fff);cursor:pointer;font:500 13px Roboto,sans-serif;position:relative}
  .spicetube-btn:hover,.spicetube-round:hover{background:rgba(var(--spice-rgb-text,255,255,255),.12)}
  .spicetube-btn.active{color:var(--spice-button,#f03)}.spicetube-btn[disabled]{opacity:.35;pointer-events:none}
  :is(.spicetube-btn,.spicetube-round,.spicetube-menu button,.spicetube-flame,.spicetube-app button,.spicetube-modal button):focus-visible{outline:2px solid var(--spice-text,#fff);outline-offset:1px}
  .spicetube-toast{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);max-width:70vw;padding:12px 18px;border-radius:8px;background:var(--spice-notification,#333);color:var(--spice-text,#fff);font:14px Roboto,sans-serif;z-index:100002;box-shadow:0 6px 24px rgba(0,0,0,.4)}
  /* Chrome puts a dropdown's own arrow right against the edge */
  :is(.sm,.spicetube-modal,.spicetube-app,.plt-bar,ytmusic-app) select:not(#x){appearance:none;padding-right:36px;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(-45deg,transparent 50%,currentColor 50%);background-size:5px 5px;background-position:right 19px center,right 14px center;background-repeat:no-repeat}
  .spicetube-toast.error{background:var(--spice-notification-error,#e22134)}
  .spicetube-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:100001}
  .spicetube-modal{width:524px;max-width:calc(100vw - 48px);max-height:calc(100vh - 64px);display:flex;flex-direction:column;background:var(--spice-card,#282828);color:var(--spice-text,#fff);border-radius:12px;font:14px/1.5 Roboto,sans-serif;outline:0}
  .spicetube-modal.large{width:760px}.spicetube-modal header{display:flex;justify-content:space-between;align-items:center;padding:20px 24px 12px}
  .spicetube-modal h1{font-size:20px;margin:0;font-weight:700}.spicetube-modal-body{padding:0 24px 24px;overflow:auto}
  .spicetube-settings{display:flex;flex-direction:column;gap:14px}.spicetube-settings label{display:flex;align-items:center;justify-content:space-between;gap:20px}.spicetube-settings label>span:last-child{display:flex;align-items:center;gap:10px}
  .spicetube-settings input{accent-color:var(--spice-button,#f03)}.spicetube-settings input[type=checkbox]{width:18px;height:18px}.spicetube-settings input[type=range]{width:170px}.spicetube-settings output{min-width:44px;text-align:right;color:var(--spice-subtext,#aaa)}
  .spicetube-settings select{background:rgba(var(--spice-rgb-text,255,255,255),.1);color:inherit;border:0;border-radius:8px;padding:8px 10px;font:14px Roboto,sans-serif}.spicetube-settings option{color:#000;background:#fff}.spicetube-settings .spicetube-btn{align-self:flex-end;border:1px solid currentColor;padding:0 14px}
  .spicetube-news::after{content:"";position:absolute;top:2px;right:2px;width:10px;height:10px;border-radius:50%;background:var(--spice-button,#f03)}
  .spicetube-menu{position:fixed;min-width:220px;max-height:70vh;overflow:auto;padding:6px;border-radius:10px;background:var(--spice-card,#282828);color:var(--spice-text,#fff);z-index:100000;box-shadow:0 8px 32px rgba(0,0,0,.5)}
  .spicetube-menu button{all:unset;box-sizing:border-box;display:flex;gap:12px;align-items:center;width:100%;padding:9px 12px;border-radius:6px;cursor:pointer;font:14px Roboto,sans-serif}
  .spicetube-menu .spicetube-icon{width:20px}.spicetube-menu svg{width:20px;height:20px}
  .spicetube-menu button:hover,.spicetube-ctx:hover{background:rgba(var(--spice-rgb-text,255,255,255),.1)}
  .spicetube-menu hr{border:0;border-top:1px solid rgba(var(--spice-rgb-text,255,255,255),.12);margin:6px 0}
  ytmusic-menu-popup-renderer:has(.spicetube-ctx){overflow-x:hidden!important;scrollbar-width:thin} /* with Windows scrollbars, the longer menu also got a sideways one */
  .spicetube-ctx{display:flex;align-items:center;gap:14px;height:48px;padding:0 16px;cursor:pointer;color:var(--spice-text,#fff);font:14px Roboto,sans-serif;white-space:nowrap}
  /* Chrome skips the songs of a long list that are off screen. Otherwise it measures all of them again and again, even while a song just plays. */
  :is(ytmusic-playlist-shelf-renderer,ytmusic-shelf-renderer) ytmusic-responsive-list-item-renderer{content-visibility:auto;contain-intrinsic-size:auto 56px}
  html.spicetube-app-open ytmusic-app-layout>:is(#content,ytmusic-player-page),html.spicetube-app-open ytmusic-player-page *{visibility:hidden!important;transition:none!important} /* or it shows around a floating player bar */
  .spicetube-app{position:fixed;right:0;overflow:auto;background:var(--spice-main,#030303);color:var(--spice-text,#fff);z-index:5;font:14px/1.5 Roboto,sans-serif}
  `;
  (async () => {
    const config = findAccount().catch((e) => console.error("[Spicetube]", e)).then(() => call("state")); // asked early, so the answer is ready when the page is
    config.catch(() => {});
    await waitFor(() => document.head && document.body && $("ytmusic-nav-bar #right-content") && $("ytmusic-app-layout"), 50);
    document.head.append(h("style", { id: "spicetube-core" }, CSS));
    Spicetube._updates = (n, newer) => {
      flame.classList.toggle("spicetube-news", n > 0 || !!newer);
      flame.title = flame.ariaLabel = newer ? `Spicetube ${newer} is available. Open the Marketplace to get it.` : n ? `Spicetube: ${n} update${n > 1 ? "s" : ""} available in the Marketplace` : "Spicetube";
      if (newer && LocalStorage.get("newer-told") !== newer) { LocalStorage.set("newer-told", newer); showNotification(`Spicetube ${newer} is available. Click the flame, then Marketplace, to get it.`, false, 10000); } // once for each version
    };
    // Works even if something added has broken the page, so it doesn't use the Marketplace
    Keyboard.registerShortcut("ctrl+shift+e", async () => {
      if (!confirm("Reset Spicetube?\n\nThis removes every extension, theme and snippet. Bookmarks, listening stats and other saved data stay.")) return;
      await call("reset").catch(() => {}); location.reload();
    });
    // Without graphics acceleration the processor draws every frame, so extensions animate less (html.spicetube-lite)
    const gl = document.createElement("canvas").getContext("webgl", { failIfMajorPerformanceCaveat: true });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    document.documentElement.classList.toggle("spicetube-lite", !gl);
    if (gl) LocalStorage.remove("lite-told");
    else if (!LocalStorage.get("lite-told")) { LocalStorage.set("lite-told", "1"); showNotification("Graphics acceleration is off, so animations are reduced. You can turn it on in chrome://settings/system", false, 10000); }
    setInterval(() => guard(tick), 250);
    new MutationObserver(() => guard(markPage)).observe($("ytmusic-app-layout"), { attributeFilter: ["player-page-open", "player-fullscreened", "is-mweb-modernization-enabled"] });
    new MutationObserver(() => guard(markPage)).observe(document.body, { childList: true }); // pages of our own open and close here
    document.addEventListener("visibilitychange", () => { if (!document.hidden) guard(tick); });
    // Lets a theme show focus outlines only to people who move around with Tab
    addEventListener("keydown", (e) => { if (e.key === "Tab") document.documentElement.classList.add("spicetube-tab"); }, true);
    addEventListener("pointerdown", () => document.documentElement.classList.remove("spicetube-tab"), true);
    Events.platformLoaded.fire(); Events.webpackLoaded.fire();
    Spicetube.Config = await config.catch((e) => { showNotification(e.message, true); return {}; });
    await runExtensions();
    for (const [id, err] of Object.entries(loaded)) if (err && err !== "needs-permission") console.error(`[Spicetube] ${id}: ${err}`);
    if (Object.values(loaded).includes("needs-permission")) showNotification("Your extensions are paused. Open the Marketplace to allow them in Chrome.", true, 10000);
    Spicetube._updates(Spicetube.Config.updates?.length, Spicetube.Config.newer);
    setTimeout(() => call("checkUpdates").then((r) => Spicetube._updates(r.updates.length, r.newer), () => {}), 15e3); // asks the internet once a day at most
  })();
})();
