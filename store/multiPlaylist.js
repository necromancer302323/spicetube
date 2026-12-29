// NAME: Save to Several Playlists
// AUTHOR: Spicetube
// DESCRIPTION: Add a song to as many playlists as you like in one go. Right-click a song, or open its three-dot menu, and choose “Save to several playlists”.
(() => {
  const { h, PopupModal, showNotification } = Spicetube;
  const style = h("style", {}, `
  .mpl{display:flex;flex-direction:column;gap:12px}.mpl input:not([type=checkbox]){box-sizing:border-box;width:100%;background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:8px;padding:9px 12px;font:14px Roboto,sans-serif}
  .mpl-list{display:flex;flex-direction:column;max-height:min(380px,45vh);overflow:auto;margin:0 -8px}.mpl-list label{display:flex;align-items:center;gap:12px;padding:7px 8px;border-radius:8px;cursor:pointer;content-visibility:auto;contain-intrinsic-size:auto 54px}.mpl-list label:hover{background:rgba(var(--spice-rgb-text),.08)}.mpl-list label[hidden]{display:none}
  .mpl-list label:has(:disabled){opacity:.55;cursor:default}.mpl-list input{width:18px;height:18px;flex:none;accent-color:var(--spice-button)}.mpl-list img{width:40px;height:40px;object-fit:cover;border-radius:5px;flex:none}
  .mpl-list span{min-width:0}.mpl-list :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mpl-list b{font-weight:500}.mpl small{color:var(--spice-subtext)}
  .mpl-end{display:flex;align-items:center;justify-content:space-between;gap:12px}.mpl-save{background:var(--spice-text)!important;color:var(--spice-on-text,var(--spice-main))!important;padding:0 18px!important;height:36px!important;border-radius:18px!important}`);
  document.head.append(style);
  const api = (path, body) => document.querySelector("ytmusic-app").networkManager.fetch(path, body);
  const text = (t) => (typeof t === "string" ? t : t?.runs?.map((r) => r.text).join("") || t?.simpleText || "");
  const reason = (e) => e?.error?.message || e?.message || "YouTube Music didn't answer";
  function* find(o, key) { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (k === key) yield v; else yield* find(v, key); }
  // The same list YouTube Music shows in its own “Save to playlist” window, most recent first
  async function playlists(id) {
    const res = await api("/playlist/get_add_to_playlist", { videoIds: [id], excludeWatchLater: true }), seen = new Set();
    return [...find(res, "playlistAddToOptionRenderer")].filter((p) => p.playlistId && !seen.has(p.playlistId) && seen.add(p.playlistId)).map((p) => ({
      id: p.playlistId, name: text(p.title), sub: text(p.shortBylineText), image: p.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.[0]?.url, has: p.containsSelectedVideos === "ALL",
    }));
  }
  async function add(playlistId, id) {
    const res = await api("/browse/edit_playlist", { playlistId, actions: [{ action: "ACTION_ADD_VIDEO", addedVideoId: id, dedupeOption: "DEDUPE_OPTION_SKIP" }] });
    if (!/SUCCEEDED/.test(res?.status)) throw Error("YouTube Music refused");
  }
  const refresh = () => { for (const ms of [500, 5000]) setTimeout(() => document.querySelector("ytmusic-app").fetchTabsData?.(), ms); }; // shows a new playlist in the sidebar

  async function open(t) {
    if (!window.ytcfg?.get?.("LOGGED_IN")) return showNotification("Sign in to YouTube Music to save songs to playlists", true);
    const list = h("div", { className: "mpl-list" }, "Loading your playlists…"), status = h("small", { role: "status" });
    const search = h("input", { type: "search", placeholder: "Find a playlist", ariaLabel: "Find a playlist", hidden: true, oninput: () => { const q = search.value.trim().toLowerCase(); for (const r of rows) r.el.hidden = !r.name.toLowerCase().includes(q); } });
    const fresh = h("input", { placeholder: "New playlist (optional name)", ariaLabel: "New playlist name", maxLength: 150, oninput: () => count() });
    const save = h("button", { type: "button", className: "spicetube-btn mpl-save", disabled: true, onclick: () => go() }, "Save");
    let rows = [];
    const picked = () => rows.filter((r) => r.box.checked && !r.box.disabled), title = () => fresh.value.replace(/[<>]/g, "").trim();
    const count = () => { const n = picked().length + (title() ? 1 : 0); save.disabled = !n; save.textContent = n ? `Save to ${n} playlist${n > 1 ? "s" : ""}` : "Save"; };
    PopupModal.display({ title: "Save to several playlists", content: h("div", { className: "mpl", onkeydown: (e) => { if (e.key === "Enter" && !save.disabled) { e.preventDefault(); go(); } } }, h("small", {}, [t.name, t.metadata.artist_name].filter(Boolean).join(" · ")), search, list, fresh, h("div", { className: "mpl-end" }, status, save)) });
    try {
      rows = (await playlists(t.id)).map((p) => {
        const box = h("input", { type: "checkbox", checked: p.has, disabled: p.has, onchange: count });
        return { ...p, box, el: h("label", {}, box, p.image && h("img", { src: p.image, alt: "", loading: "lazy" }), h("span", {}, h("b", {}, p.name), h("small", {}, p.has ? "Already in this playlist" : p.sub))) };
      });
      list.replaceChildren(...(rows.length ? rows.map((r) => r.el) : ["You don't have any playlists yet. Type a name below to make one."]));
      search.hidden = rows.length < 9;
    } catch (e) { list.textContent = `Couldn't load your playlists: ${reason(e)}`; }
    async function go() {
      const todo = picked(), name = title(), failed = [];
      save.disabled = fresh.disabled = true; for (const r of rows) r.box.disabled = true;
      let n = 0;
      // One after another: YouTube Music refuses edits that arrive at the same time
      for (const r of todo) {
        status.textContent = `Saving ${++n} of ${todo.length + (name ? 1 : 0)}…`;
        try { await add(r.id, t.id); r.has = true; } catch (e) { failed.push([r.name, reason(e)]); }
      }
      if (name) {
        status.textContent = "Making the new playlist…";
        try { if (!(await api("/playlist/create", { title: name, privacyStatus: "PRIVATE", videoIds: [t.id] }))?.playlistId) throw Error("YouTube Music refused"); fresh.value = ""; refresh(); } catch (e) { failed.push([name, reason(e)]); }
      }
      const done = todo.length + (name ? 1 : 0) - failed.length;
      if (!failed.length) { if (list.isConnected) PopupModal.hide(); return showNotification(`Saved “${t.name}” to ${done} playlist${done > 1 ? "s" : ""}`); }
      // Whatever failed stays ticked, so Save tries just those again
      for (const r of rows) r.box.disabled = !!r.has;
      fresh.disabled = false; count();
      status.textContent = `Saved to ${done}. Failed: ${failed.map(([a, b]) => `${a} (${b})`).join(", ")}`;
      if (!list.isConnected) showNotification(status.textContent, true, 6000);
    }
  }
  const item = new Spicetube.ContextMenu.Item("Save to several playlists", (_, t) => open(t), undefined, '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 6h12v2H3V6zm0 4h12v2H3v-2zm0 4h8v2H3v-2zm14-2h2v4h4v2h-4v4h-2v-4h-4v-2h4v-4z"/></svg>');
  item.register();
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/multiPlaylist.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off); item.deregister(); style.remove();
  });
})();
