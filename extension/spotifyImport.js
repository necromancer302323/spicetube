// NAME: Spotify Import
// AUTHOR: Spicetube
// DESCRIPTION: Copy a Spotify playlist into YouTube Music. Paste a link, check the matches, then create the playlist.
// Search and scoring are ported from https://github.com/sigma67/spotify_to_ytmusic (MIT License, Copyright (c) 2022 sigma67).
/*
MIT License

Copyright (c) 2022 sigma67

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(() => {
  const { h, CustomApp, Platform, showNotification } = Spicetube;
  const SONGS_ONLY = "EgWKAQIIAWoKEAkQBRAKEAMQBA==", BATCH = 100, WORKERS = 3;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const api = (path, body) => document.querySelector("ytmusic-app").networkManager.fetch(path, body);

  // ---- Matching
  // Same result as Python's difflib.SequenceMatcher(a, b).ratio()
  function matching(a, b) {
    let best = 0, ai = 0, bi = 0, prev = [];
    for (let i = 0; i < a.length; i++) {
      const row = [];
      for (let j = 0; j < b.length; j++) if (a[i] === b[j]) {
        row[j] = (prev[j - 1] || 0) + 1;
        if (row[j] > best) { best = row[j]; ai = i - best + 1; bi = j - best + 1; }
      }
      prev = row;
    }
    return best && best + matching(a.slice(0, ai), b.slice(0, bi)) + matching(a.slice(ai + best), b.slice(bi + best));
  }
  const ratio = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); return a.length + b.length ? (2 * matching(a, b)) / (a.length + b.length) : 1; };
  function score(r, t) {
    const parts = r.title.split("-"), title = !r.isSong && parts.length === 2 ? parts[1].trim() : r.title;
    const s = [ratio(title, t.name), ratio(r.artist, t.artist)];
    if (r.duration && t.duration) s.push((1 - (Math.abs(r.duration - t.duration) * 2) / t.duration) * 5);
    if (r.isSong && r.album && t.album) s.push(ratio(r.album, t.album));
    return (s.reduce((a, b) => a + b, 0) / s.length) * (r.isSong ? 2 : 1);
  }
  // Not in the original, which always takes the top score: decides which matches the user should check
  const VERSION = /\b(live|karaoke|instrumental|remix|mashup|cover|acoustic|sped up|slowed|nightcore|tribute|8d|bass boosted|clean|sessions?|made famous|originally performed)\b/gi;
  const versions = (s) => [...new Set((s.match(VERSION) || []).map((v) => v.toLowerCase()))].sort().join();
  const plain = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[([](feat|ft|with)\b.*?[)\]]/g, "").replace(/ - .*(remaster|version|edit|mix|from).*$/, "").replace(/[([][^)\]]*(remaster|version|edit|official|video|audio|from)[^)\]]*[)\]]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function isSure(r, t) {
    if (r.isUpload) return false; // uploaded by a fan, so it could be anything
    const title = plain(r.title), name = plain(t.name), words = new Set(plain(r.artist).split(" "));
    const titleOk = !!name && (ratio(title, name) > 0.9 || (!r.isSong && title.endsWith(` ${name}`)));
    const artistOk = t.artists.some((a) => { const w = plain(a).split(" ").filter(Boolean); return w.length && w.every((x) => words.has(x)); });
    // Music videos often run longer than the song, so only songs need the same length
    const lengthOk = !r.isSong || !r.duration || !t.duration || Math.abs(r.duration - t.duration) <= Math.max(10, t.duration * 0.05);
    return titleOk && artistOk && lengthOk && versions(`${r.title} ${r.artist}`) === versions(`${t.name} ${t.artist}`);
  }

  // ---- YouTube Music
  function* find(o, key) { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k === key) yield v; else yield* find(v, key); }
  const pageType = (run) => run.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || "";
  function parse(res, filtered) {
    const out = [];
    for (const kind of ["musicCardShelfRenderer", "musicResponsiveListItemRenderer"]) for (const i of find(res, kind)) {
      const col = (n) => i.flexColumns?.[n]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
      const titleRuns = i.title?.runs || col(0), runs = i.subtitle?.runs || col(1);
      const watch = titleRuns[0]?.navigationEndpoint?.watchEndpoint || find(i.overlay, "watchEndpoint").next().value;
      const type = watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType || "";
      if (!watch?.videoId || !/_(ATV|OMV|UGC|OFFICIAL_SOURCE_MUSIC)$/.test(type)) continue; // skips podcasts, albums and artists
      const groups = [[]];
      for (const r of runs) if (r.text.trim() === "•") groups.push([]); else groups.at(-1).push(r);
      const artists = runs.filter((r) => /_(ARTIST|USER_CHANNEL)$/.test(pageType(r))).map((r) => r.text);
      const time = runs.map((r) => r.text.trim()).find((x) => /^\d+(:\d\d)+$/.test(x));
      out.push({
        id: watch.videoId, isSong: type.endsWith("_ATV"), isUpload: type.endsWith("_UGC"), title: titleRuns.map((r) => r.text).join(""),
        artist: artists.length ? artists.join(" ") : (groups[filtered ? 0 : 1] || []).map((r) => r.text).join(""),
        album: runs.find((r) => pageType(r).endsWith("_ALBUM"))?.text, duration: time ? time.split(":").reduce((a, b) => a * 60 + +b, 0) : 0,
        image: (i.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [])[0]?.url,
      });
    }
    return out;
  }
  async function search(query, params) {
    for (let n = 0; ; n++) {
      try {
        const res = await api("/search", { query, ...(params && { params }) });
        if (!res?.contents) throw Error("no contents");
        return parse(res, !!params);
      } catch (e) {
        if (n === 3) throw Error("YouTube Music stopped answering searches. Wait a minute, then continue.");
        await sleep(1000 * 3 ** n);
      }
    }
  }
  async function match(t) {
    const query = `${t.artist} ${t.name.replace(/ \(feat.*\..+\)/, "")}`.replaceAll(" &", "");
    const pick = (list) => list.map((r) => ({ ...r, sure: isSure(r, t), score: score(r, t) })).sort((a, b) => b.sure - a.sure || b.score - a.score)[0] || null;
    const song = pick(await search(query, SONGS_ONLY));
    if (song?.sure) return song;
    const any = pick(await search(`${t.artists[0]} ${t.name}`)); // some tracks only exist as videos, or are hard to find with every artist named
    return pick([song, any].filter(Boolean));
  }

  // ---- Spotify
  const track = (name, artists, album, ms) => ({ name: name.trim(), artists, artist: artists.join(" "), album, duration: ms / 1000 });
  async function fromLink(url) {
    const p = await Spicetube._call("spotify", { url });
    if (!p) throw Error(`Spicetube needs a reload first: click ↻ on its card in chrome://extensions, then press ${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+R here.`); // an older sw.js is still running
    return { name: p.name, truncated: p.truncated, tracks: p.tracks.map((t) => track(t.title, t.subtitle.split(/,\u00a0/), "", t.duration)) };
  }
  function parseCSV(text) {
    const rows = [[]]; let cell = "", quoted = false;
    text = text.replace(/^\ufeff/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ",") { rows.at(-1).push(cell); cell = ""; }
      else if (c === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); }
      else if (c !== "\r") cell += c;
    }
    rows.at(-1).push(cell);
    return rows.filter((r) => r.some(Boolean));
  }
  async function fromCSV(file) {
    const [head = [], ...rows] = parseCSV(await file.text());
    const col = (re) => head.findIndex((c) => re.test(c.trim())), at = (r, i) => (i < 0 ? "" : r[i] || "");
    const name = col(/^(track|song)?[ _]?(name|title)$/i), artist = col(/^(track )?artists?([ _]?name)?(\(s\)|s)?$/i), album = col(/^album([ _]?(name|title))?$/i), ms = col(/duration.*ms|ms.*duration/i);
    if (name < 0 || artist < 0) throw Error("This CSV needs “Track Name” and “Artist Name(s)” columns.");
    return { name: file.name.replace(/\.csv$/i, "").replaceAll("_", " "), tracks: rows.filter((r) => at(r, name).trim()).map((r) => track(at(r, name), at(r, artist).split(/[;,]\s*/).filter(Boolean), at(r, album), +at(r, ms) || 0)) };
  }

  // ---- State. Kept outside the page, so matching carries on while you browse elsewhere
  let job = null, root = null; // job: {name, tracks, truncated, results: [undefined | null | match], running, saving, error, done}
  const isOver = (j) => j.results.filter((r) => r !== undefined).length === j.tracks.length;
  async function start(load) {
    try {
      const p = await load();
      if (!p.tracks.length) throw Error("No songs found there.");
      job = { ...p, results: Array(p.tracks.length).fill(undefined), privacy: "PRIVATE" };
      run(job);
    } catch (e) { const p = root?.querySelector(".si-error"); if (p) p.textContent = e.message; else showNotification(e.message, true, 7000); }
  }
  async function run(j) {
    j.running = true; j.error = ""; draw();
    let next = 0;
    await Promise.all(Array.from({ length: WORKERS }, async () => {
      while (job === j && !j.error && next < j.tracks.length) {
        const i = next++;
        if (j.results[i] !== undefined) continue;
        try { const r = await match(j.tracks[i]); j.results[i] = r && { ...r, on: r.sure }; progress(); }
        catch (e) { j.error = e.message; }
      }
    }));
    j.running = false;
    if (job === j) { draw(); if (!root?.isConnected && !j.error) showNotification(`Spotify Import: “${j.name}” is ready to check`); }
  }
  const picked = (j) => [...new Set(j.results.filter((r) => r?.on).map((r) => r.id))];
  async function create(j) {
    const ids = picked(j);
    j.saving = true; draw();
    try {
      if (!j.playlistId) {
        const res = await api("/playlist/create", { title: j.name.replace(/[<>]/g, "").trim().slice(0, 150) || "Spotify playlist", description: "Copied from Spotify", privacyStatus: j.privacy, videoIds: ids.slice(0, BATCH) });
        if (!res?.playlistId) throw Error("YouTube Music gave no reason.");
        j.playlistId = res.playlistId; j.saved = Math.min(BATCH, ids.length); j.ids = ids;
      }
      while (j.saved < j.ids.length) { // if this fails part way, trying again continues from here
        const part = j.ids.slice(j.saved, j.saved + BATCH);
        const res = await api("/browse/edit_playlist", { playlistId: j.playlistId, actions: part.map((id) => ({ action: "ACTION_ADD_VIDEO", addedVideoId: id, dedupeOption: "DEDUPE_OPTION_SKIP" })) });
        if (!/SUCCEEDED/.test(res?.status)) throw Error("YouTube Music refused some songs.");
        j.saved += part.length; draw();
      }
      j.done = true;
      // The sidebar only loads its playlists once, so reload them. The second try is for when the server is slow to list the new one.
      for (const ms of [500, 5000]) setTimeout(() => document.querySelector("ytmusic-app").fetchTabsData?.(), ms);
    } catch (e) { // YouTube Music rejects with {error: {code, message}}
      const why = e?.error?.code === 401 ? "Sign in to YouTube Music first." : e?.error?.message || e?.message || "Check your connection.";
      showNotification(j.playlistId ? `${j.saved} of ${j.ids.length} songs were added. Press “Add the rest” to continue. (${why})` : `The playlist wasn't created. ${why}`, true, 8000);
    }
    j.saving = false; draw();
  }

  // ---- Page
  const CSS = `
  .si{max-width:900px;margin:0 auto;padding:32px 40px 60px;font:14px/1.5 Roboto,sans-serif;color:var(--spice-text)}.si h1{font-size:32px;margin:0 0 8px}.si h2{font-size:18px;margin:28px 0 8px}
  .si p{margin:0 0 16px;color:var(--spice-subtext)}.si a{color:var(--spice-button)}.si-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px}
  .si :is(input[type=text],select){box-sizing:border-box;background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:8px;padding:9px 12px;font:14px Roboto,sans-serif}.si input[type=text]{flex:1 1 280px;min-width:0}.si option{color:#000;background:#fff}
  .si button{all:unset;cursor:pointer;padding:8px 16px;border-radius:18px;background:rgba(var(--spice-rgb-text),.12);font:500 14px Roboto,sans-serif}.si button:focus-visible{outline:2px solid var(--spice-text)}.si button.main{background:var(--spice-button);color:var(--spice-on-button,var(--spice-main))}.si button[disabled]{opacity:.5;pointer-events:none}
  .si progress{width:100%;height:6px;accent-color:var(--spice-button)}
  .si-row{display:grid;grid-template-columns:20px 40px minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:center;padding:7px 0;border-top:1px solid rgba(var(--spice-rgb-text),.08)}.si-row img{width:40px;height:40px;object-fit:cover;border-radius:4px}
  .si-row div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.si-row small{color:var(--spice-subtext)}.si-row input{accent-color:var(--spice-button);width:16px;height:16px;margin:0}`;
  const time = (s) => { s = Math.round(s); return s ? ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : ""; };
  const button = (label, onclick, main, disabled) => h("button", { type: "button", className: main ? "main" : "", disabled: !!disabled, onclick }, label);
  const songs = (n) => `${n} ${n === 1 ? "song" : "songs"}`;
  const createLabel = (n) => `Create playlist with ${songs(n)}`;
  const status = (j) => `Finding songs: ${j.results.filter((r) => r !== undefined).length} of ${j.tracks.length}`;
  function progress() {
    const bar = root?.querySelector("progress");
    if (bar && job) { bar.value = job.results.filter((r) => r !== undefined).length; root.querySelector(".si-status").textContent = status(job); }
  }
  function row(t, r) {
    const text = (name, sub) => h("div", { title: `${name}\n${sub}` }, name, h("br"), h("small", {}, sub));
    return h("label", { className: "si-row" },
      r ? h("input", { type: "checkbox", checked: r.on, disabled: !!(job.saving || job.playlistId), ariaLabel: `Include ${t.name}`, onchange: (e) => { r.on = e.target.checked; const b = root.querySelector(".si-create"), n = picked(job).length; b.textContent = createLabel(n); b.disabled = !n; } }) : h("span"),
      r?.image ? h("img", { src: r.image, alt: "", loading: "lazy" }) : h("span"),
      text(t.name, t.artists.join(", ") + time(t.duration)), r ? text(r.title, `${r.artist}${time(r.duration)}${r.isSong ? "" : r.isUpload ? " · fan upload" : " · video"}`) : h("small", {}, "Not found"));
  }
  function startView() {
    const link = h("input", { type: "text", placeholder: "https://open.spotify.com/playlist/...", ariaLabel: "Spotify playlist link", onkeydown: (e) => { e.stopPropagation(); if (e.key === "Enter") go.click(); } });
    const go = button("Find songs", async () => { go.disabled = true; root.querySelector(".si-error").textContent = ""; await start(() => fromLink(link.value.trim())); go.disabled = false; }, true);
    const file = h("input", { type: "file", accept: ".csv,text/csv", hidden: true, onchange: () => file.files[0] && start(() => fromCSV(file.files[0])) });
    return [
      h("p", {}, "Paste a link to a public Spotify playlist or album. You can check every match before anything is added to your account."),
      h("div", { className: "si-bar" }, link, go),
      h("p", { className: "si-error", role: "alert", style: { color: "var(--spice-text)" } }),
      h("h2", {}, "Over 100 songs, private playlists or Liked Songs"),
      h("p", {}, "Spotify links only show the first 100 songs. For the rest, export the playlist as a CSV file at ", h("a", { href: "https://exportify.net", target: "_blank", rel: "noopener" }, "exportify.net"), " (a separate website that asks you to sign in to Spotify), then choose the file here."),
      h("div", { className: "si-bar" }, button("Choose CSV file", () => file.click()), file)];
  }
  function reviewView(j) {
    const rows = j.tracks.map((t, i) => [t, j.results[i]]), on = picked(j).length;
    const again = button(j.done ? "Copy another" : "Start over", () => { job = null; draw(); }, j.done, j.saving);
    if (j.done) return [h("p", {}, `Done. “${j.name}” now has ${songs(j.ids.length)} on YouTube Music.`), h("div", { className: "si-bar" }, button("Open playlist", () => Platform.History.push(`/browse/VL${j.playlistId}`), true), again)];
    const cut = j.truncated && h("p", {}, "Spotify links only show the first 100 songs. If this playlist is longer, start over with a CSV file to get all of it.");
    if (!isOver(j)) return [h("h2", {}, j.name), cut, h("p", { className: "si-status", role: "status" }, status(j)), h("progress", { max: j.tracks.length, value: j.results.filter((r) => r !== undefined).length, ariaLabel: "Progress" }),
      j.error && h("p", {}, j.error), h("div", { className: "si-bar" }, j.error && !j.running && button("Continue", () => run(j), true), again)];
    const group = (title, note, list) => list.length > 0 && [h("h2", {}, `${title} (${list.length})`), note && h("p", {}, note), ...list.map(([t, r]) => row(t, r))];
    const locked = !!(j.saving || j.playlistId);
    return [cut, h("div", { className: "si-bar" },
      h("input", { type: "text", value: j.name, maxLength: 150, disabled: locked, ariaLabel: "Playlist name", onkeydown: (e) => e.stopPropagation(), oninput: (e) => { j.name = e.target.value; } }),
      h("select", { ariaLabel: "Who can see it", disabled: locked, onchange: (e) => { j.privacy = e.target.value; } }, [["PRIVATE", "Private"], ["UNLISTED", "Unlisted"], ["PUBLIC", "Public"]].map(([v, l]) => h("option", { value: v, selected: v === j.privacy }, l))),
      h("button", { type: "button", className: "main si-create", disabled: j.saving || !on, onclick: () => create(j) }, j.saving ? "Adding songs…" : j.playlistId ? "Add the rest" : createLabel(on)), again),
      group("Check these", "These might be a different song or version, so they're left out unless you tick them.", rows.filter(([, r]) => r && !r.sure)),
      group("Not found", "", rows.filter(([, r]) => !r)),
      group("Matched", "", rows.filter(([, r]) => r?.sure))].flat();
  }
  function draw() {
    if (!root) return;
    const top = root.scrollTop;
    root.replaceChildren(h("div", { className: "si" }, h("style", {}, CSS), h("h1", {}, "Spotify Import"), job ? reviewView(job) : startView()));
    root.scrollTop = top;
  }
  CustomApp.register({ id: "spotify-import", name: "Spotify Import", icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M4 6h10v2H4V6zm0 4h10v2H4v-2zm0 4h6v2H4v-2zm13-8v7.200l2.600-2.600L21 12l-5 5-5-5 1.400-1.400 2.600 2.600V6h2z"/></svg>', render: (el) => { root = el; draw(); } });
})();
