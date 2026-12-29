// NAME: Listening Stats
// AUTHOR: Spicetube
// DESCRIPTION: Your top songs, top artists and listening time for the last 7, 30 or 180 days. Counted from when you turn it on and stored only on this computer.
(() => {
  const { h, Player, LocalStorage, CustomApp } = Spicetube, KEEP_DAYS = 180;
  const db = JSON.parse(LocalStorage.get("stats") || '{"days":{},"songs":{}}'); // days[date][id] = [ms, plays]; songs[id] = [name, artist, image]
  const dayKey = (ago = 0) => { const d = new Date(); d.setDate(d.getDate() - ago); return d.toLocaleDateString("en-CA"); };
  let last = null, heard = 0, counted = false, dirty = false;
  function save() {
    if (!dirty) return;
    dirty = false;
    const oldest = dayKey(KEEP_DAYS);
    for (const d of Object.keys(db.days)) if (d < oldest) delete db.days[d];
    const used = new Set(Object.values(db.days).flatMap(Object.keys));
    for (const id of Object.keys(db.songs)) if (!used.has(id)) delete db.songs[id];
    LocalStorage.set("stats", JSON.stringify(db));
  }
  Player.addEventListener("songchange", () => { heard = 0; counted = false; last = null; save(); });
  Player.addEventListener("onplaypause", () => { last = null; });
  Player.addEventListener("onprogress", () => {
    const now = performance.now(), delta = last === null ? 0 : now - last, t = Player.data.item;
    last = now;
    if (delta <= 0 || delta > 5000) return; // the computer slept, or playback stalled
    heard += delta; dirty = true;
    const row = ((db.days[dayKey()] ??= {})[t.id] ??= [0, 0]);
    row[0] += Math.round(delta);
    db.songs[t.id] = [t.name, t.metadata.artist_name, t.metadata.image_url];
    if (!counted && heard >= Math.min(30e3, Player.getDuration() / 2)) { counted = true; row[1]++; } // a play is 30 seconds, or half of a short song
  });
  setInterval(save, 10e3);
  addEventListener("pagehide", save);
  const time = (ms) => { const m = Math.round(ms / 60e3); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const plays = (n) => `${n} ${n === 1 ? "play" : "plays"}`;
  function render(el, range = 30) {
    const since = dayKey(range - 1), songs = {}, artists = {};
    for (const [d, rows] of Object.entries(db.days)) if (d >= since) for (const [id, [ms, n]] of Object.entries(rows)) {
      const [, artist] = db.songs[id];
      (songs[id] ??= [0, 0])[0] += ms; songs[id][1] += n;
      (artists[artist] ??= [0, 0])[0] += ms; artists[artist][1] += n;
    }
    const top = (o) => Object.entries(o).sort((a, b) => b[1][0] - a[1][0]).slice(0, 10), total = Object.values(songs).reduce((a, s) => a + s[0], 0);
    const row = (i, name, sub, [ms, n], img, go) => h("div", { style: { display: "flex", alignItems: "center", gap: "14px", padding: "8px 0", cursor: go ? "pointer" : "" }, onclick: go },
      h("span", { style: { width: "22px", color: "var(--spice-subtext)" } }, String(i + 1)), img && h("img", { src: img, alt: "", style: { width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px" } }),
      h("div", { style: { flex: 1, minWidth: 0 } }, h("div", { style: { fontWeight: 500 } }, name), sub && h("small", { style: { color: "var(--spice-subtext)" } }, sub)),
      h("small", { style: { color: "var(--spice-subtext)", whiteSpace: "nowrap" } }, `${time(ms)} · ${plays(n)}`));
    const col = (title, rows) => h("section", { style: { flex: "1 1 360px", minWidth: 0 } }, h("h2", { style: { fontSize: "20px", margin: "0 0 8px" } }, title), rows);
    el.replaceChildren(h("div", { style: { maxWidth: "1100px", margin: "0 auto", padding: "32px 40px 60px" } },
      h("h1", { style: { fontSize: "32px", margin: "0 0 16px" } }, "Listening Stats"),
      h("div", { style: { display: "flex", gap: "8px", marginBottom: "24px" } }, [7, 30, KEEP_DAYS].map((r) => h("button", { className: `spicetube-btn${r === range ? " active" : ""}`, style: { border: "1px solid currentColor", padding: "0 14px" }, onclick: () => render(el, r) }, `${r} days`))),
      h("p", { style: { fontSize: "18px", margin: "0 0 28px" } }, total ? `${time(total)} across ${Object.keys(songs).length} songs` : "Nothing yet. Play some music and come back."),
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "40px" } }, total ? [
        col("Top songs", top(songs).map(([id, v], i) => row(i, db.songs[id][0], db.songs[id][1], v, db.songs[id][2], () => Player.playUri(`ytmusic:track:${id}`)))),
        col("Top artists", top(artists).map(([a, v], i) => row(i, a || "Unknown artist", "", v)))] : [])));
  }
  CustomApp.register({ id: "stats", name: "Listening Stats", icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M5 9.200h3V19H5V9.200zM10.600 5h2.800v14h-2.800V5zm5.600 8H19v6h-2.800v-6z"/></svg>', render: (el) => render(el) });
})();
