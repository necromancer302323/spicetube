// NAME: Playlist Folders
// AUTHOR: Spicetube
// DESCRIPTION: Put the playlists in your sidebar into folders. Click “New folder”, tick the playlists that go in it, or drag a playlist onto a folder. Only changes this sidebar, never your playlists.
(() => {
  const { h, icon, LocalStorage, PopupModal } = Spicetube, ENTRY = "ytmusic-guide-entry-renderer";
  const style = h("style", {}, `
  .plf-on{display:flex!important;flex-direction:column}.plf-on>*{flex:none}.plf-on>.plf-hide{display:none!important}
  .plf-on>.plf-in{padding-left:14px;box-sizing:border-box;--from:translateY(-6px);animation:spicetube-in .15s var(--spicetube-ease)}
  .plf-new,.plf-folder{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;cursor:pointer;border-radius:8px;color:var(--spice-text,#fff);font:500 14px Roboto,sans-serif}
  .plf-new{gap:8px;margin:0 16px 8px;padding:6px 10px;color:var(--spice-subtext,#aaa);font-size:13px}.plf-folder{height:44px;margin:0 8px;padding:0 6px 0 10px}
  :is(.plf-new,.plf-folder):hover{background:rgba(var(--spice-rgb-text,255,255,255),.1)}:is(.plf-new,.plf-folder,.plf-edit):focus-visible{outline:2px solid var(--spice-text,#fff);outline-offset:-2px}
  .plf-folder b{flex:1;min-width:0;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.plf-folder small{color:var(--spice-subtext,#aaa)}
  .plf-arrow{margin:0 -6px;transition:transform .15s var(--spicetube-ease)}.plf-folder[aria-expanded=true] .plf-arrow{transform:rotate(90deg)}
  .plf-edit{all:unset;display:inline-flex;padding:5px;border-radius:50%;opacity:0}.plf-folder:hover .plf-edit,.plf-edit:focus-visible{opacity:1}.plf-edit:hover{background:rgba(var(--spice-rgb-text,255,255,255),.15)}
  .plf-drop{box-shadow:inset 0 0 0 2px var(--spice-button,#f03)}
  .plf-form{display:flex;flex-direction:column;gap:12px}.plf-form input:not([type=checkbox]){background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:8px;padding:9px 12px;font:14px Roboto,sans-serif}
  .plf-list{display:flex;flex-direction:column;max-height:min(380px,45vh);overflow:auto;margin:0 -8px}.plf-list label{display:flex;align-items:center;gap:12px;padding:8px;border-radius:8px;cursor:pointer}.plf-list label:hover{background:rgba(var(--spice-rgb-text),.08)}.plf-list input{width:18px;height:18px;flex:none;accent-color:var(--spice-button)}.plf-list span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.plf-list small{color:var(--spice-subtext)}
  .plf-end{display:flex;justify-content:flex-end;gap:8px}.plf-end button{border:1px solid currentColor;padding:0 16px}.plf-end button:first-child{margin-right:auto}`);
  document.head.append(style);
  const svg = (d, size = 20) => icon(`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor"><path d="${d}"/></svg>`);
  const FOLDER = "M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2zM4 6h5.200l2 2H20v10H4V6z", ARROW = "M9 6l6 6-6 6V6z", PEN = "M3 17.300V21h3.700L17.800 9.900l-3.700-3.700L3 17.300zM20.700 7a1 1 0 0 0 0-1.400l-2.300-2.300a1 1 0 0 0-1.400 0l-1.800 1.800 3.700 3.700L20.700 7z";
  // folders: [{ id, name, open, ids: [playlist page ids, such as VLPL…] }]
  let folders = [];
  try { folders = JSON.parse(LocalStorage.get("folders")) || []; } catch { /* unreadable: start empty */ }
  const save = () => { LocalStorage.set("folders", JSON.stringify(folders)); draw(); };
  const idOf = (e) => e.data?.navigationEndpoint?.browseEndpoint?.browseId, nameOf = (e) => e.data?.formattedTitle?.runs?.map((r) => r.text).join("") || e.data?.formattedTitle?.simpleText || "";
  const folderOf = (id) => folders.find((f) => f.ids.includes(id));
  function move(id, folder) { for (const f of folders) f.ids = f.ids.filter((x) => x !== id); folder?.ids.push(id); }

  // Playlists are shown in another order with CSS only. YouTube Music keeps its own list, so it can still update it.
  let box = null, last = "";
  const heads = new Map(); // folder id -> its row
  const entries = () => (box ? [...box.children].filter((e) => e.localName === ENTRY) : []);
  const add = h("button", { type: "button", className: "plf-new", onclick: () => edit() }, svg(FOLDER, 18), "New folder");
  const watch = new MutationObserver(() => sync());
  function sync() {
    if (!box?.isConnected || !entries().some((e) => /^VL/.test(idOf(e) || ""))) {
      const now = [...document.querySelectorAll("#guide ytmusic-guide-section-renderer #items")].find((x) => [...x.children].some((e) => e.localName === ENTRY && /^VL/.test(idOf(e) || "")));
      if (!now) return;
      if (now !== box) { reset(); box = now; watch.disconnect(); watch.observe(box, { childList: true }); }
    }
    if (add.nextSibling !== box) box.before(add);
    const key = entries().map((e) => idOf(e)).join() + [...heads.values()].every((e) => e.parentNode === box);
    if (key !== last) draw();
  }
  function draw() {
    if (!box) return;
    const all = entries(), place = new Map(), shown = new Set(all.map(idOf));
    folders.forEach((f, i) => f.ids.forEach((id, n) => place.set(id, [f, (i + 1) * 1000 + n + 1])));
    box.classList.toggle("plf-on", folders.length > 0);
    all.forEach((e, i) => {
      const id = idOf(e), [f, order] = place.get(id) || [null, id === "VLLM" ? 0 : 1e6 + i]; // Liked music stays on top
      e.style.order = folders.length ? order : "";
      e.classList.toggle("plf-in", !!f); e.classList.toggle("plf-hide", !!f && !f.open);
      e.draggable = true;
    });
    for (const [id, el] of heads) if (!folders.some((f) => f.id === id)) { el.remove(); heads.delete(id); }
    folders.forEach((f, i) => {
      let el = heads.get(f.id);
      if (!el) heads.set(f.id, el = h("div", { className: "plf-folder", role: "button", tabIndex: 0,
        onclick: () => { const x = folders.find((y) => y.id === f.id); x.open = !x.open; save(); },
        onkeydown: (e) => { if (e.target === el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); el.click(); } } },
      h("span", { className: "plf-arrow spicetube-icon" }, svg(ARROW, 22)), svg(FOLDER), h("b"), h("small"),
      h("button", { type: "button", className: "plf-edit", title: "Edit folder", ariaLabel: "Edit folder", onclick: (e) => { e.stopPropagation(); edit(folders.find((x) => x.id === f.id)); } }, svg(PEN, 16))));
      const n = f.ids.filter((id) => shown.has(id)).length;
      el.style.order = (i + 1) * 1000; el.ariaExpanded = String(!!f.open); el.title = f.name; el.dataset.folder = f.id;
      el.querySelector("b").textContent = f.name; el.querySelector("small").textContent = n;
      if (el.parentNode !== box) box.append(el);
    });
    watch.takeRecords(); // our own changes
    last = entries().map((e) => idOf(e)).join() + [...heads.values()].every((e) => e.parentNode === box);
  }
  function edit(f) {
    const name = h("input", { value: f?.name || "", placeholder: "Folder name", ariaLabel: "Folder name", maxLength: 80, onkeydown: (e) => { if (e.key === "Enter") ok(); } });
    const rows = entries().map((e) => { const id = idOf(e), other = folderOf(id); return { id, box: h("input", { type: "checkbox", checked: !!f && other === f }), name: nameOf(e), other: other && other !== f ? other.name : "" }; }).filter((r) => r.id);
    const ok = () => {
      const t = f || { id: crypto.randomUUID(), open: true, ids: [] };
      t.name = name.value.trim() || "New folder";
      if (!f) folders.push(t);
      for (const r of rows) if (r.box.checked !== (folderOf(r.id) === t)) move(r.id, r.box.checked ? t : null);
      PopupModal.hide(); save();
    };
    const b = (label, fn) => h("button", { type: "button", className: "spicetube-btn", onclick: fn }, label);
    PopupModal.display({ title: f ? "Edit folder" : "New folder", content: h("div", { className: "plf-form" }, name,
      h("div", { className: "plf-list" }, rows.map((r) => h("label", {}, r.box, h("span", {}, r.name), r.other && h("small", {}, `in ${r.other}`)))),
      h("div", { className: "plf-end" }, f ? b("Delete folder", () => { folders = folders.filter((x) => x !== f); PopupModal.hide(); save(); }) : h("span", { style: { marginRight: "auto" } }), b("Cancel", () => PopupModal.hide()), b(f ? "Save" : "Create", ok))) });
    name.focus();
  }

  // Dragging a playlist onto a folder, or onto a playlist inside one. Dropping it on a playlist outside takes it out.
  let dragged = null, over = null;
  const mark = (el) => { if (over === el) return; over?.classList.remove("plf-drop"); over = el; over?.classList.add("plf-drop"); };
  const target = (e) => { const el = e.target.closest?.(`.plf-folder, ${ENTRY}`); return dragged && el?.parentNode === box ? el : null; };
  const on = {
    dragstart(e) { const el = e.target.closest?.(ENTRY); dragged = el && el.parentNode === box ? idOf(el) : null; if (dragged && folders.length) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", nameOf(el)); } },
    dragover(e) { const el = target(e); mark(el); if (el) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } },
    drop(e) {
      const el = target(e);
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      const id = el.localName === ENTRY && idOf(el), f = id ? folderOf(id) : folders.find((x) => x.id === el.dataset.folder);
      if (id !== dragged) { move(dragged, f); save(); }
      on.dragend();
    },
    dragend() { dragged = null; mark(null); },
  };
  for (const [k, fn] of Object.entries(on)) addEventListener(k, fn, true);
  function reset() {
    for (const e of entries()) { e.classList.remove("plf-in", "plf-hide"); e.style.order = ""; e.removeAttribute("draggable"); }
    box?.classList.remove("plf-on"); for (const el of heads.values()) el.remove(); heads.clear(); last = "";
  }
  const timer = setInterval(() => { if (!document.hidden) sync(); }, 1500); // renamed or reloaded playlists reuse the same rows
  sync();
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/playlistFolders.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off);
    for (const [k, fn] of Object.entries(on)) removeEventListener(k, fn, true);
    clearInterval(timer); watch.disconnect(); reset(); add.remove(); style.remove();
  });
})();
