// NAME: Quick Search
// AUTHOR: Spicetube
// DESCRIPTION: Press Cmd+K (Ctrl+K on Windows) anywhere, type a song, and press Enter to play it. Shift+Enter plays it next. Finds artists, albums and playlists too.
(() => {
  const { h, icon, Player, Platform, Keyboard, showNotification } = Spicetube, KEYS = ["meta+k", "ctrl+k"];
  const SONGS_ONLY = "EgWKAQIIAWoKEAkQBRAKEAMQBA==", PAGES = { ARTIST: "Artist", ALBUM: "Album", PLAYLIST: "Playlist" };
  const SEARCH = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M15.500 14h-.8l-.3-.3a6.500 6.500 0 1 0-.7.7l.3.3v.8l5 5 1.500-1.500-5-5zm-6 0a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9z"/></svg>';
  const style = h("style", {}, `
  .qs{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);display:flex;justify-content:center;align-items:flex-start;padding-top:12vh}
  .qs-box{width:min(640px,calc(100vw - 48px));max-height:72vh;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:var(--spice-card);color:var(--spice-text);box-shadow:0 24px 80px rgba(0,0,0,.6);font:14px/1.4 Roboto,sans-serif}
  .qs{animation:spicetube-in .1s ease-out;--from:none} /* used all the time, so it only fades for a moment */
  .qs-top{display:flex;align-items:center;gap:12px;padding:0 18px;border-bottom:1px solid rgba(var(--spice-rgb-text),.12)}.qs-top input{all:unset;flex:1;padding:17px 0;font-size:18px;color:var(--spice-text)}.qs-top input::placeholder{color:var(--spice-subtext)}
  .qs-list{overflow:auto;padding:6px}.qs-list h2{font-size:12px;font-weight:500;color:var(--spice-subtext);margin:10px 12px 4px}.qs-msg{padding:18px;color:var(--spice-subtext)}
  .qs-row{display:flex;align-items:center;gap:12px;padding:7px 12px;border-radius:8px;cursor:pointer}.qs-row[aria-selected=true]{background:rgba(var(--spice-rgb-text),.12)}
  .qs-row img{width:40px;height:40px;object-fit:cover;border-radius:5px;flex:none}.qs-row.artist img{border-radius:50%}.qs-text{flex:1;min-width:0}.qs-text div,.qs-text small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.qs-text small{color:var(--spice-subtext);font-size:13px}
  .qs-next{visibility:hidden}.qs-row:is(:hover,[aria-selected=true]) .qs-next{visibility:visible}
  .qs-help{padding:9px 18px;border-top:1px solid rgba(var(--spice-rgb-text),.12);color:var(--spice-subtext);font-size:12px}`);
  document.head.append(style);
  const api = (body) => document.querySelector("ytmusic-app").networkManager.fetch("/search", body);
  function* find(o, key) { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k === key) yield v; else yield* find(v, key); }
  const pageOf = (ep) => ep?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType?.replace("MUSIC_PAGE_TYPE_", "");
  function parse(res) {
    return [...find(res, "musicResponsiveListItemRenderer")].map((i) => {
      const runs = (n) => i.flexColumns?.[n]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [], text = (n) => runs(n).map((r) => r.text).join("");
      const watch = runs(0)[0]?.navigationEndpoint?.watchEndpoint, page = pageOf(i.navigationEndpoint);
      return { name: text(0), sub: text(1), image: i.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.[0]?.url, video: watch?.videoId, page, browse: i.navigationEndpoint?.browseEndpoint?.browseId };
    }).filter((x) => x.name && (x.video || PAGES[x.page]));
  }
  let view = null, input, list, results = [], picked = 0, run = 0, timer = 0, loading = false, pending = null;
  async function search() {
    const query = input.value.trim(), mine = ++run;
    if (!query) { loading = false; results = []; return message("Type a song, artist or album."); }
    loading = true;
    if (!results.length) message("Searching…");
    // Either request may fail on its own; show whatever arrives
    const [songs, all] = await Promise.all([api({ query, params: SONGS_ONLY }).then(parse).catch(() => null), api({ query }).then(parse).catch(() => null)]);
    if (mine !== run || !view) return; // typed something else meanwhile
    loading = false;
    if (!songs && !all) { results = []; pending = null; return message("Search didn't work. Check your connection and try again."); }
    const seen = new Set(), uniq = (x) => !seen.has(x.video || x.browse) && seen.add(x.video || x.browse);
    const tracks = [...(songs || []), ...(all || []).filter((x) => x.video)].filter(uniq).slice(0, 7);
    results = [...tracks, ...(all || []).filter((x) => !x.video).filter(uniq).slice(0, 5)];
    picked = 0; draw();
    if (pending) { const p = pending; pending = null; choose(results[0], p.next); }
  }
  const message = (text) => list.replaceChildren(h("div", { className: "qs-msg", role: "status" }, text));
  function draw() {
    if (!results.length) return message("Nothing found.");
    const row = (x, n) => h("div", { className: `qs-row${x.page === "ARTIST" ? " artist" : ""}`, role: "option", id: `qs-${n}`, "aria-selected": String(n === picked), onmousemove: () => n !== picked && select(n), onclick: () => choose(x) },
      x.image ? h("img", { src: x.image, alt: "" }) : null, h("div", { className: "qs-text" }, h("div", {}, x.name), h("small", {}, x.sub)),
      x.video && h("button", { type: "button", className: "spicetube-btn qs-next", title: "Play next", ariaLabel: `Play ${x.name} next`, tabIndex: -1, onclick: (e) => { e.stopPropagation(); choose(x, true); } }, icon("next", 18)));
    const split = results.findIndex((x) => !x.video), rows = results.map(row);
    list.replaceChildren(...(split === 0 ? [] : [h("h2", {}, "Songs"), ...rows.slice(0, split < 0 ? undefined : split)]), ...(split < 0 ? [] : [h("h2", {}, "Artists, albums and playlists"), ...rows.slice(split)]));
    select(picked);
  }
  function select(n) {
    picked = n;
    for (const r of list.querySelectorAll(".qs-row")) r.setAttribute("aria-selected", String(r.id === `qs-${n}`));
    input.setAttribute("aria-activedescendant", `qs-${n}`);
    list.querySelector(`#qs-${n}`)?.scrollIntoView({ block: "nearest" });
  }
  async function choose(x, next) {
    if (!x) return;
    if (next && x.video && Player.data) {
      try { await Spicetube.addToQueue(`ytmusic:track:${x.video}`, { next: true }); showNotification(`Playing next: ${x.name}`); } catch { showNotification(`Couldn't add ${x.name} to the queue`, true); }
      return input?.focus(); // stays open, so several songs can be lined up
    }
    close();
    Platform.History.push(x.video ? `/watch?v=${x.video}&list=RDAMVM${x.video}` : `/browse/${x.browse}`); // RDAMVM: keep playing similar songs afterwards, like the site does
  }
  function onkeydown(e) {
    e.stopPropagation(); // keep YouTube Music's own hotkeys out of the box
    if (e.isComposing) return;
    if (e.key === "Escape" || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (results.length) select((picked + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (loading || timer) { pending = { next: e.shiftKey }; clearTimeout(timer); if (timer) { timer = 0; search(); } } // typed and pressed Enter before results arrived
      else choose(results[picked], e.shiftKey);
    }
  }
  function open() {
    if (view) return close();
    input = h("input", { type: "text", placeholder: "Search YouTube Music", ariaLabel: "Quick search", role: "combobox", spellcheck: false, autocomplete: "off", oninput: () => { pending = null; clearTimeout(timer); timer = setTimeout(() => { timer = 0; search(); }, 220); } });
    list = h("div", { className: "qs-list", role: "listbox", ariaLabel: "Results" });
    view = h("div", { className: "qs", onmousedown: (e) => { if (e.target === view) close(); }, onkeydown }, h("div", { className: "qs-box", role: "dialog", ariaLabel: "Quick search" },
      h("div", { className: "qs-top" }, icon(SEARCH), input), list, h("div", { className: "qs-help" }, "↑↓ choose · Enter play · Shift+Enter play next · Esc close")));
    results = []; picked = 0; pending = null; loading = false;
    document.body.append(view); message("Type a song, artist or album."); input.focus();
  }
  function close() { view?.remove(); view = null; clearTimeout(timer); timer = 0; run++; }
  // Esc is handled here first, so it doesn't also close a page or view underneath
  const onEsc = (e) => { if (view && e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  addEventListener("keydown", onEsc, true);
  Keyboard.registerShortcut(KEYS, open);
  const btn = new Spicetube.Topbar.Button(`Quick search (${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+K)`, SEARCH, open);
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/quickSearch.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off); removeEventListener("keydown", onEsc, true);
    close(); btn.deregister(); Keyboard._deregisterShortcut(KEYS); style.remove();
  });
})();
