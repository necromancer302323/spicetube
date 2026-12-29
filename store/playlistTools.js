// NAME: Playlist Sort and Filter
// AUTHOR: Spicetube
// DESCRIPTION: Search inside a playlist and sort it by title, artist, album or length, then play it in that order. Only changes what you see, never the playlist itself.
(() => {
  const { h, icon, Player, Queue, showNotification } = Spicetube, SHELF = "ytmusic-playlist-shelf-renderer", ROW = "ytmusic-responsive-list-item-renderer", MORE = "ytmusic-continuation-item-renderer";
  const style = h("style", {}, `
  .plt{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:4px 0 14px;font:14px Roboto,sans-serif;color:var(--spice-text)}
  .plt :is(input,select){box-sizing:border-box;height:36px;background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:18px;padding:0 14px;font:14px Roboto,sans-serif}.plt input{flex:1 1 180px;min-width:0;max-width:320px}.plt option{color:#000;background:#fff}
  .plt .plt-play{background:var(--spice-text);color:var(--spice-on-text,var(--spice-main));padding:0 14px;height:36px;border-radius:18px;gap:6px}.plt [hidden]{display:none!important}.plt small{color:var(--spice-subtext);font-size:13px}
  ${SHELF} .plt-on{display:flex!important;flex-direction:column}${SHELF} .plt-on>${ROW}.plt-hide{display:none!important}
  ${SHELF} .plt-on>${MORE}{order:-1}`); // at the top, so YouTube Music keeps loading until it has every song
  document.head.append(style);
  const plain = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const info = new WeakMap(); // row data -> {id, title, artist, album, length, text}
  function read(d) {
    if (info.has(d)) return info.get(d);
    const col = (n) => d.flexColumns?.[n]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map((r) => r.text).join("") || "";
    const time = d.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text, t = time?.runs?.[0]?.text || time?.simpleText || "";
    const x = { id: d.playlistItemData?.videoId, title: col(0), artist: col(1), album: col(2), length: t.split(":").reduce((a, b) => a * 60 + (+b || 0), 0) };
    x.text = plain(`${x.title} ${x.artist} ${x.album}`);
    info.set(d, x);
    return x;
  }
  const by = (k) => (a, b) => (!a[k]) - (!b[k]) || (typeof a[k] === "string" ? a[k].localeCompare(b[k], undefined, { sensitivity: "base", numeric: true }) : a[k] - b[k]); // blanks go last
  const SORTS = [["", "Playlist order"], ["title", "Title"], ["artist", "Artist"], ["album", "Album"], ["length", "Shortest first"], ["-length", "Longest first"]];
  let shelf = null, last = "", list = [];
  const query = h("input", { type: "search", placeholder: "Find in playlist", ariaLabel: "Find in playlist", oninput: () => apply(), onkeydown: (e) => e.stopPropagation() });
  const sort = h("select", { ariaLabel: "Sort by", onchange: () => apply() }, SORTS.map(([v, l]) => h("option", { value: v }, l)));
  const count = h("small", { role: "status" });
  const play = h("button", { type: "button", className: "spicetube-btn plt-play", hidden: true, onclick: () => playList() }, icon("play", 18), "Play these");
  const bar = h("div", { className: "plt" }, query, sort, play, count);
  const active = () => !!(query.value.trim() || sort.value);
  const box = () => shelf?.querySelector(ROW)?.parentNode;
  const rows = () => [...(box()?.children || [])].filter((r) => r.matches(ROW) && r.data);
  const more = () => !!box()?.querySelector(`:scope > ${MORE}`);
  function apply(force = true) {
    if (!shelf) return;
    const all = rows(), key = `${all.length}|${all[0]?.data.playlistItemData?.playlistSetVideoId}|${all.at(-1)?.data.playlistItemData?.playlistSetVideoId}|${more()}`;
    if (!force && key === last) return;
    last = key;
    const on = active(), words = plain(query.value).split(/\s+/).filter(Boolean), items = all.map((el) => ({ el, ...read(el.data) }));
    box()?.classList.toggle("plt-on", on);
    list = items.filter((x) => words.every((w) => x.text.includes(w)));
    if (sort.value === "-length") list.sort((a, b) => b.length - a.length); else if (sort.value) list.sort(by(sort.value));
    const place = new Map(list.map((x, i) => [x.el, i]));
    for (const { el } of items) { el.classList.toggle("plt-hide", on && !place.has(el)); el.style.order = on && place.has(el) ? place.get(el) : ""; }
    play.hidden = !on || !list.length;
    count.textContent = !on ? "" : more() ? `Loading songs… ${items.length} so far` : words.length ? `${list.length} of ${items.length} songs` : `${items.length} songs`;
  }
  // Plays the first song, then swaps whatever YouTube Music queued after it for the rest of the list
  async function playList() {
    const ids = list.map((x) => x.id).filter(Boolean), [first, ...rest] = ids;
    if (!first) return showNotification("None of these songs can be played", true);
    play.disabled = true;
    try {
      Player.playUri(`ytmusic:track:${first}`);
      for (let i = 0; i < 75 && Queue.track?.id !== first; i++) await new Promise((r) => setTimeout(r, 200));
      if (Queue.track?.id !== first) throw Error("the first song didn't start");
      await new Promise((r) => setTimeout(r, 1000)); // let its own queue finish loading
      for (let i = Queue.items.length - 1; i > Queue.index; i--) Queue.remove(i);
      for (let i = 0; i < rest.length; i += 50) await Spicetube.addToQueue(rest.slice(i, i + 50));
      showNotification(`Playing ${ids.length} ${ids.length === 1 ? "song" : "songs"} in this order`);
    } catch (e) { showNotification(`Couldn't play this list: ${e?.message || "YouTube Music didn't answer"}`, true); }
    play.disabled = false;
  }
  function reset() { for (const r of rows()) { r.classList.remove("plt-hide"); r.style.order = ""; } box()?.classList.remove("plt-on"); }
  let url = "";
  const timer = setInterval(() => {
    const here = new URLSearchParams(location.search).get("list");
    const now = location.pathname === "/playlist" ? [...document.querySelectorAll(SHELF)].find((s) => s.offsetParent && s.data) : null;
    if (!now) return;
    if (now !== shelf || here !== url) { reset(); shelf = now; url = here; last = ""; query.value = ""; sort.value = ""; } // a different playlist
    if (bar.parentNode !== shelf) shelf.prepend(bar);
    apply(false);
  }, 300);
  // Dragging a song while the list is sorted or filtered could move it somewhere unexpected in the real playlist
  const noDrag = (e) => { if (active() && e.target.closest?.(`${SHELF} .plt-on`)) { e.preventDefault(); e.stopImmediatePropagation(); showNotification("Switch back to playlist order to rearrange songs"); } };
  addEventListener("dragstart", noDrag, true);
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/playlistTools.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off); removeEventListener("dragstart", noDrag, true);
    clearInterval(timer); reset(); bar.remove(); style.remove();
  });
})();
