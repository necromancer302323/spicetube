// NAME: Bookmark
// AUTHOR: Spicetube
// DESCRIPTION: Save pages, songs or a moment in a song, and jump back from the top bar.
(() => {
  const { h, Player, Platform, LocalStorage, PopupModal, showNotification } = Spicetube;
  let marks = JSON.parse(LocalStorage.get("bookmarks") || "[]"), pendingSeek = null;
  const save = (m) => { if (m) { marks.unshift(m); showNotification(`Bookmarked ${m.name}`); } LocalStorage.set("bookmarks", JSON.stringify(marks)); };
  const song = (t, ms) => ({ name: t.name, sub: t.metadata.artist_name + (ms ? ` · ${Player.formatTime(ms)}` : ""), path: `/watch?v=${t.id}`, id: t.id, ms: ms || 0 });
  function go(m) {
    PopupModal.hide();
    if (m.id && m.id === Player.data?.item.id) return Player.seek(m.ms || 0);
    if (m.ms) pendingSeek = m;
    Platform.History.push(m.path);
  }
  Player.addEventListener("songchange", (e) => { if (pendingSeek?.id === e.data.item.id) Player.seek(pendingSeek.ms); pendingSeek = null; });
  function open() {
    const btn = (l, fn) => h("button", { className: "spicetube-btn", onclick: fn }, l), t = Player.data?.item;
    PopupModal.display({ title: "Bookmarks", content: h("div", {},
      h("div", { style: { display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" } },
        location.pathname !== "/watch" && btn("+ This page", () => { save({ name: document.querySelector("ytmusic-responsive-header-renderer h1, ytmusic-immersive-header-renderer h1")?.textContent.trim() || document.title, sub: "Page", path: location.pathname + location.search }); open(); }),
        t && btn("+ This song", () => { save(song(t)); open(); }), t && btn("+ This moment", () => { save(song(t, Player.getProgress())); open(); })),
      marks.length ? null : h("p", {}, "No bookmarks yet."),
      marks.map((m, i) => h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 0" } },
        h("div", {}, h("div", { style: { fontWeight: 600 } }, m.name), h("small", {}, m.sub)),
        h("div", { style: { display: "flex" } }, btn("Open", () => go(m)), btn("Remove", () => { marks.splice(i, 1); save(); open(); }))))) });
  }
  new Spicetube.Topbar.Button("Bookmarks", "bookmark", open);
  new Spicetube.ContextMenu.Item("Bookmark song", (_, t) => save(song(t)), undefined, "bookmark").register();
})();
