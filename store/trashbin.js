// NAME: Trashbin
// AUTHOR: Spicetube
// DESCRIPTION: Throw songs or artists in the bin and they get skipped automatically. Use the bin button or the right-click menu.
(() => {
  const { h, Player, LocalStorage, showNotification } = Spicetube;
  const bin = JSON.parse(LocalStorage.get("trashbin") || '{"songs":{},"artists":{}}');
  const save = () => { LocalStorage.set("trashbin", JSON.stringify(bin)); update(); };
  // Artists without a channel link are keyed by name
  const keys = (t) => t.artists.map((a) => a.uri || `name:${a.name}`);
  const isTrashed = (t) => !!t && (t.uri in bin.songs || keys(t).some((k) => k in bin.artists));
  function toggleSong(t) {
    if (t.uri in bin.songs) { delete bin.songs[t.uri]; showNotification(`Restored ${t.name}`); }
    else { bin.songs[t.uri] = `${t.name} · ${t.metadata.artist_name}`; showNotification(`${t.name} is in the trashbin`); }
    save();
    if (t.uri === Player.data?.item.uri && t.uri in bin.songs) Player.next();
  }
  function toggleArtist(t) {
    const k = keys(t)[0], n = t.artists[0].name;
    if (k in bin.artists) { delete bin.artists[k]; showNotification(`Restored ${n}`); }
    else { bin.artists[k] = n; showNotification(`Songs by ${n} will be skipped`); }
    save();
    if (isTrashed(Player.data?.item)) Player.next();
  }
  const widget = new Spicetube.Playbar.Widget("Throw to trashbin", "trash", () => Player.data && toggleSong(Player.data.item));
  function update() {
    const t = isTrashed(Player.data?.item);
    widget.active = t; widget.label = t ? "Restore from trashbin" : "Throw to trashbin";
  }
  let goingBack = false; // pressing Previous lets you land on a trashed song on purpose
  const back = Player.back;
  Player.back = () => { goingBack = true; back(); };
  addEventListener("click", (e) => { if (e.target.closest?.(".ytmusicPlayerControlsPreviousButton, .previous-button")) goingBack = true; }, true);
  Player.addEventListener("songchange", (e) => {
    update();
    if (!goingBack && isTrashed(e.data.item)) { showNotification(`Skipped ${e.data.item.name}`); Player.next(); }
    goingBack = false;
  });
  new Spicetube.ContextMenu.Item("Trash song / restore", (_, t) => toggleSong(t), undefined, "trash").register();
  new Spicetube.ContextMenu.Item("Trash artist / restore", (_, t) => toggleArtist(t), (_, t) => !!t.artists[0]?.name, "trash").register();
  function list() {
    const section = (title, obj) => [h("h3", {}, title), Object.keys(obj).length ? null : h("p", {}, "Empty"),
      ...Object.entries(obj).map(([k, n]) => h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } }, n,
        h("button", { className: "spicetube-btn", onclick: () => { delete obj[k]; save(); list(); } }, "Restore")))];
    Spicetube.PopupModal.display({ title: "Trashbin", content: h("div", {}, section("Songs", bin.songs), section("Artists", bin.artists)) });
  }
  new Spicetube.Menu.Item("Trashbin contents", false, list).register();
  update();
})();
