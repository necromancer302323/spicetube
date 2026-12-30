// NAME: Mini Player
// AUTHOR: Spicetube
// DESCRIPTION: A small window with the cover, controls and lyrics that stays on top of your other apps (in Safari and Firefox it's an ordinary window). Button in the player bar. Lyrics send the song title and artist to lrclib.net; the lyrics button turns them off.
(() => {
  const { h, icon, Player, LocalStorage, showNotification } = Spicetube;
  const CSS = `
  *{box-sizing:border-box}html,body{margin:0;height:100%}body{display:flex;flex-direction:column;gap:12px;padding:14px;background:var(--spice-main);color:var(--spice-text);font:14px/1.35 Roboto,-apple-system,sans-serif;overflow:hidden;user-select:none}
  .art{flex:1 1 0;min-height:0;display:flex;align-items:center;justify-content:center}.art img{max-width:100%;max-height:100%;aspect-ratio:1;object-fit:cover;border-radius:10px}
  .side{display:flex;flex-direction:column;gap:8px;min-width:0;flex:none}
  .top{display:flex;align-items:center;gap:6px}.names{flex:1;min-width:0}.names b,.names span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.names b{font-size:15px}.names span{color:var(--spice-subtext);font-size:13px}
  .line{min-height:2.7em;display:flex;align-items:center;justify-content:center;text-align:center;font-size:15px;font-weight:600;overflow:hidden}.line[hidden]{display:none}
  button{all:unset;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;cursor:pointer;color:var(--spice-text);flex:none}button:hover{background:rgba(var(--spice-rgb-text),.12)}button:focus-visible,input:focus-visible{outline:2px solid var(--spice-text)}
  button.on{color:var(--spice-button)}.play{width:44px;height:44px;background:var(--spice-text)!important;color:var(--spice-main)}
  .row{display:flex;align-items:center;justify-content:center;gap:14px}.time{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--spice-subtext);font-variant-numeric:tabular-nums}
  input{appearance:none;flex:1;min-width:0;height:4px;margin:0;border-radius:2px;cursor:pointer;background:linear-gradient(to right,var(--spice-button) var(--v,0%),rgba(var(--spice-rgb-text),.25) var(--v,0%))}input::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:var(--spice-text)}
  .spicetube-icon{display:inline-flex}.like:not(.on) path{fill:none;stroke:currentColor;stroke-width:1.8}
  @media (max-aspect-ratio:1/1) and (max-height:330px){.art{display:none}body{justify-content:center}}
  @media (min-aspect-ratio:1/1){body{flex-direction:row;align-items:center}.art{flex:0 0 auto;height:100%;max-width:42%}.side{flex:1}}
  @media (min-aspect-ratio:1/1) and (max-height:170px){.line,.time{display:none}}`;
  const HEART = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 21l-1.500-1.300C5.400 15.100 2 12 2 8.300A5.300 5.300 0 0 1 7.400 3c1.800 0 3.500.8 4.600 2.100A6.100 6.100 0 0 1 16.600 3 5.300 5.300 0 0 1 22 8.300c0 3.700-3.400 6.800-8.500 11.400L12 21z"/></svg>';
  let win = null, lyricsOn = LocalStorage.get("mini-lyrics") !== "0";

  // ---- Lyrics: [{ms, text}], or null when there are none
  const cache = new Map();
  const get = async (path, params) => { const r = await fetch(`https://lrclib.net/api/${path}?${new URLSearchParams(params)}`); return r.ok ? r.json() : r.status === 404 ? null : Promise.reject(Error(r.status)); };
  async function lyrics(t, secs) {
    const track_name = t.name.replace(/\s*[([][^)\]]*(official|video|audio|lyric|remaster|hd|4k|visuali[sz]er)[^)\]]*[)\]]/gi, "").trim(), artist_name = t.artists[0]?.name || "";
    let hit = await get("get", { track_name, artist_name, duration: Math.round(secs) });
    if (!hit?.syncedLyrics) hit = ((await get("search", { q: `${artist_name} ${track_name}` })) || []).find((x) => x.syncedLyrics && Math.abs(x.duration - secs) < 4);
    return hit?.syncedLyrics?.split("\n").map((l) => l.match(/^\[(\d+):([\d.]+)\]\s*(.*)$/)).filter(Boolean).map((m) => ({ ms: (m[1] * 60 + +m[2]) * 1000, text: m[3] || "♪" })) || null;
  }
  function lineFor(t) {
    const secs = Player.getDuration() / 1000;
    if (t.metadata.is_advertisement === "true") return "";
    if (!cache.has(t.id)) {
      if (!(secs > 0)) return ""; // the length isn't known right after a song change
      cache.set(t.id, "loading");
      lyrics(t, secs).then((l) => cache.set(t.id, l), () => { cache.set(t.id, "failed"); setTimeout(() => cache.delete(t.id), 10e3); }); // tried again after 10 seconds
    }
    const l = cache.get(t.id);
    if (l === "loading") return "…";
    if (l === "failed") return "Couldn't load lyrics";
    return l ? l.findLast((x) => x.ms <= Player.getProgress() + 200)?.text || "♪" : "No synced lyrics for this song";
  }

  async function toggle() {
    if (win) return win.close();
    let w; // Safari and Firefox get an ordinary small window
    try { w = window.documentPictureInPicture ? await documentPictureInPicture.requestWindow({ width: 320, height: 470 }) : window.open("", "spicetube-mini", "popup,width=320,height=470"); if (!w) throw Error("allow pop-ups for YouTube Music"); } catch (e) { return showNotification(`Couldn't open the mini player: ${e.message}`, true); }
    win = w; btn.active = true;
    const b = (label, ic, fn, cls = "") => h("button", { type: "button", className: cls, title: label, ariaLabel: label, onclick: () => { fn(); setTimeout(update, 150); } }, icon(ic, 22));
    const img = h("img", { alt: "" }), name = h("b"), artist = h("span"), line = h("div", { className: "line" }), cur = h("span"), dur = h("span");
    const like = b("Like", HEART, () => Player.toggleHeart(), "like"), play = b("Play", "play", () => Player.togglePlay(), "play");
    const words = b("Lyrics", "lyrics", () => { lyricsOn = !lyricsOn; LocalStorage.set("mini-lyrics", lyricsOn ? "1" : "0"); });
    const seek = h("input", { type: "range", min: 0, max: 1, step: 1000, ariaLabel: "Seek", oninput: () => fill(), onchange: () => Player.seek(Math.max(2, +seek.value)) });
    const fill = () => { seek.style.setProperty("--v", `${(seek.value / seek.max) * 100}%`); cur.textContent = Player.formatTime(+seek.value); };
    const doc = w.document, colors = ["main", "text", "subtext", "button", "rgb-text"];
    doc.title = "Mini Player";
    doc.head.append(h("style", {}, CSS));
    doc.body.append(h("div", { className: "art" }, img), h("div", { className: "side" },
      h("div", { className: "top" }, h("div", { className: "names" }, name, artist), words, like), line,
      h("div", { className: "time" }, cur, seek, dur),
      h("div", { className: "row" }, b("Previous", "back", () => Player.back()), play, b("Next", "next", () => Player.next()))));
    let playing = null, shown = null;
    function update() {
      if (win !== w) return;
      const css = getComputedStyle(document.documentElement); // follows theme changes and Dynamic Colors
      for (const c of colors) doc.documentElement.style.setProperty(`--spice-${c}`, css.getPropertyValue(`--spice-${c}`));
      const t = Player.data?.item;
      if (!t) { name.textContent = "Nothing playing"; return; }
      const key = `${t.id}|${t.name}|${t.metadata.image_url}`;
      if (shown !== key) { shown = key; img.src = t.metadata.image_url || `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`; name.textContent = t.name; artist.textContent = t.metadata.artist_name; }
      const on = Player.isPlaying(), liked = Player.getHeart();
      if (on !== playing) { playing = on; play.replaceChildren(icon(on ? "pause" : "play", 24)); play.title = play.ariaLabel = on ? "Pause" : "Play"; }
      like.classList.toggle("on", liked); like.title = like.ariaLabel = liked ? "Remove like" : "Like";
      words.classList.toggle("on", lyricsOn); line.hidden = !lyricsOn;
      if (lyricsOn) { const text = lineFor(t); if (line.textContent !== text) line.textContent = text; }
      seek.max = Math.max(1, Player.getDuration()); dur.textContent = Player.formatTime(Player.getDuration());
      if (!seek.matches(":active")) { seek.value = Player.getProgress(); fill(); }
    }
    doc.addEventListener("keydown", (e) => {
      if (e.target.matches?.("button, input") && e.key !== "Escape") return;
      if (e.key === " ") { e.preventDefault(); Player.togglePlay(); } else if (e.key === "ArrowRight") Player.next(); else if (e.key === "ArrowLeft") Player.back(); else if (e.key === "Escape") w.close();
    });
    w.setInterval(update, 250); // its own timer, because the main window's slows down in the background
    w.addEventListener("pagehide", () => { win = null; btn.active = false; });
    update();
  }
  const btn = new Spicetube.Playbar.Button("Mini player", '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v5h-2V6H4v12h6v2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm9 9h8a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z"/></svg>', toggle);
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/miniPlayer.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off);
    win?.close(); btn.deregister();
  });
})();
