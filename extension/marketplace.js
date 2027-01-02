// The Marketplace custom app: browse, toggle and add extensions, themes and snippets.
(() => {
  const S = window.Spicetube;
  if (!S || S._marketplace) return;
  S._marketplace = true;
  const { h, icon } = S;
  let tab = "browse", kind = "", query = "", data = null, root = null, dirty = false;
  // Shown first in Browse and Installed; everything else keeps its order.
  const TOP = ["audioQuality.js", "equalizer.js", "fullAppDisplay.js", "glass.js", "miniPlayer.js", "neverPause.js", "palettes.ini", "popupLyrics.js", "quickSearch.js", "rotatingCover.css", "sleepTimer.js", "slimScrollbar.css", "volumePercentage.js"];
  const rank = (i) => (TOP.indexOf(i.id.split("/").pop()) + 1) || TOP.length + 1;
  const CSS = `
  .sm{max-width:1200px;margin:0 auto;padding:32px 40px 60px}
  .sm-head{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:20px}.sm-head h1{font-size:32px;font-weight:700;margin:0 auto 0 0}
  .sm input,.sm textarea,.sm select{box-sizing:border-box;background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:8px;padding:9px 12px;font:14px Roboto,sans-serif}
  .sm select option{color:#000;background:#fff}
  .sm-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:24px}
  .sm-tabs button,.sm-btn{all:unset;cursor:pointer;padding:8px 16px;border-radius:18px;background:rgba(var(--spice-rgb-text),.1);font:500 14px Roboto,sans-serif}
  .sm-tabs button:hover,.sm-btn:hover{background:rgba(var(--spice-rgb-text),.18)}
  .sm-tabs .on,.sm-btn.primary{background:var(--spice-text);color:var(--spice-on-text,var(--spice-main))}.sm-btn[disabled]{opacity:.5;pointer-events:none}
  .sm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
  .sm-card{display:flex;flex-direction:column;gap:8px;padding:18px;border-radius:12px;background:rgba(var(--spice-rgb-text),.06);border:1px solid transparent;min-height:120px}
  .sm-card{content-visibility:auto;contain-intrinsic-size:auto 160px}.sm-card.on{border-color:var(--spice-button)}
  .sm-card h3{margin:0;font-size:16px;font-weight:600}.sm-card p{margin:0;color:var(--spice-subtext);flex:1}
  .sm-row{display:flex;align-items:center;justify-content:space-between;gap:10px}.sm small{color:var(--spice-subtext)}
  .sm-switch{all:unset;cursor:pointer;flex:none;width:40px;height:22px;border-radius:11px;background:rgba(var(--spice-rgb-text),.25);position:relative;transition:background .15s ease-out}
  .sm-switch::after{content:"";position:absolute;width:16px;height:16px;border-radius:50%;background:#fff;top:3px;left:3px;transition:transform .15s var(--spicetube-ease)}
  .sm-switch[aria-checked=true]{background:var(--spice-button)}.sm-switch[aria-checked=true]::after{transform:translateX(18px)}
  .sm-card select{min-width:0;flex:0 1 auto;text-overflow:ellipsis}.sm-swatches{display:flex;gap:6px;flex:none}.sm-swatches i{width:22px;height:22px;border-radius:50%;border:1px solid rgba(var(--spice-rgb-text),.2)}
  .sm-note{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;border-radius:10px;background:rgba(var(--spice-rgb-text),.1);margin-bottom:20px}
  .sm-err{color:#ff7a7a}.sm-form{display:flex;flex-direction:column;gap:12px;max-width:720px}.sm-form textarea{min-height:220px;font-family:ui-monospace,Menlo,monospace;font-size:12px}
  /* The same red in every theme. A bubble grows from where the mouse comes in, and shrinks to where it leaves. It is a red copy on top that only shows inside a circle. */
  .sm-danger{all:unset;position:relative;align-self:flex-start;cursor:pointer;margin-top:4px;padding:14px 28px;border-radius:24px;box-shadow:inset 0 0 0 2px var(--spice-text);color:var(--spice-text);font:700 16px Roboto,sans-serif}
  .sm-danger::before{content:"Uninstall Spicetube…";content:"Uninstall Spicetube…" / "";position:absolute;inset:0;padding:inherit;border-radius:inherit;background:#f00;color:#fff;clip-path:circle(0 at var(--x,50%) var(--y,50%));transition:clip-path var(--t,.55s) cubic-bezier(.4,0,.2,1)}
  .sm-danger:is(.on,:focus-visible)::before{clip-path:circle(142% at var(--x,50%) var(--y,50%))}
  .sm-danger:focus-visible{outline:2px solid var(--spice-text);outline-offset:3px}
  @media (prefers-reduced-motion:reduce){.sm-danger::before{transition:none}}
  .sm-form h2{font-size:18px;margin:12px 0 0}.sm-form p{margin:0}
  .sm-end{display:flex;align-items:center;gap:8px;flex:none}.sm-gear{all:unset;cursor:pointer;display:inline-flex;padding:4px;border-radius:50%;color:var(--spice-subtext)}.sm-gear:hover{color:var(--spice-text);background:rgba(var(--spice-rgb-text),.12)}.sm-card a{color:inherit}`;
  const GEAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19.400 13a7.500 7.500 0 0 0 0-2l2.100-1.600a.5.5 0 0 0 .1-.7l-2-3.400a.5.5 0 0 0-.6-.2l-2.500 1a7.300 7.300 0 0 0-1.700-1l-.4-2.600a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 0-.5.5l-.4 2.600a7.700 7.700 0 0 0-1.700 1l-2.500-1a.5.5 0 0 0-.6.2l-2 3.400a.5.5 0 0 0 .1.700L4.600 11a7.900 7.900 0 0 0 0 2l-2.100 1.600a.5.5 0 0 0-.1.700l2 3.400c.1.2.4.3.6.2l2.500-1a7.300 7.300 0 0 0 1.700 1l.4 2.600c0 .3.2.5.5.5h4c.3 0 .5-.2.5-.5l.4-2.600a7.700 7.700 0 0 0 1.700-1l2.500 1c.2.1.5 0 .6-.2l2-3.400a.5.5 0 0 0-.1-.7zM12 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z"/></svg>';

  const act = async (op, args) => {
    try {
      const res = await S._call(op, args);
      if (!res?.updates) throw Error(`Spicetube needs a reload: click ↻ on its card in chrome://extensions, then press ${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+R here.`); // an older sw.js is still running
      S._updates(res.updates.length, res.newer);
      return (data = res);
    } catch (e) { S.showNotification(e.message, true, 6000); return null; } finally { render(); }
  };
  // Extensions that can clean up after themselves call preventDefault() on this event. The rest need a reload.
  function unload(id) {
    if (!(id in S._loaded)) return;
    if (window.dispatchEvent(new CustomEvent("spicetube:disable", { detail: id, cancelable: true }))) dirty = true;
    else delete S._loaded[id]; // so it can be started again without a reload
  }
  // Dynamic Colors and themes both set the colors, so the last one chosen wins
  const DYNAMIC = "bundled/dynamicColors.js";
  async function pickTheme(args) {
    const res = await act("theme", args);
    if (!res || !args.id || !data.items.find((i) => i.id === DYNAMIC)?.enabled) return res;
    if (!(await act("toggle", { id: DYNAMIC, on: false }))) return res;
    unload(DYNAMIC);
    render();
    S.showNotification("Dynamic Colors turned off so your theme can show");
    return data;
  }
  async function toggle(i) {
    if (!(await act("toggle", { id: i.id, on: !i.enabled }))) return;
    if (i.type !== "extension") return;
    if (i.enabled) unload(i.id);
    else await S._run(i.id);
    render();
  }
  async function added(res) {
    if (!res) return;
    const item = res.items.find((i) => i.id === res.addedId);
    if (item.type === "theme") await pickTheme({ id: item.id });
    if (item.type === "extension") {
      if (item.id in S._loaded) dirty = true;
      else await S._run(item.id);
    }
    tab = "installed"; kind = query = "";
    render();
    S.showNotification(`Added ${item.name}`);
  }
  async function install(i) {
    if (i.type === "theme") await pickTheme({ id: i.id });
    else if (!(await act("toggle", { id: i.id, on: true }))) return;
    else if (i.type === "extension") await S._run(i.id);
    render();
    const now = data.items.find((x) => x.id === i.id);
    if (now?.installed && !S._loaded[i.id]) S.showNotification(`Installed ${i.name}`);
  }
  async function remove(i) {
    if (!(await act("remove", { id: i.id }))) return;
    if (i.type === "extension") unload(i.id);
    render();
    S.showNotification(`Removed ${i.name}`);
  }
  // Store items can be installed again with one click. Code the user added is gone for good, so ask first.
  async function askRemove(i) {
    if (i.source !== "app" || (i.url && (await S._call("community").catch(() => null))?.items.some((c) => c.url === i.url))) return remove(i);
    ask(`Remove ${i.name}?`, "You added this one yourself, so its code will be deleted. To use it again, you'd have to add it again.", "Remove", () => remove(i));
  }

  async function update(i) {
    if (!(await act("update", { id: i.id }))) return false;
    if (i.type === "extension" && i.id in S._loaded) dirty = true; // the old version keeps running until a reload
    render();
    return true;
  }
  async function updateAll() {
    let n = 0;
    for (const i of data.items.filter((x) => data.updates.includes(x.id))) if (await update(i)) n++;
    if (n) S.showNotification(`Updated ${n} item${n > 1 ? "s" : ""}`);
  }
  async function checkNow(e) {
    e.target.setAttribute("disabled", "");
    try {
      const { updates, newer, failed } = await S._call("checkUpdates", { force: true });
      data.updates = updates; data.newer = newer; S._updates(updates.length, newer);
      S.showNotification(`${updates.length ? `${updates.length} update${updates.length > 1 ? "s" : ""} available` : newer ? `Spicetube ${newer} is available` : "Everything is up to date"}${failed ? `. Couldn't check ${failed}.` : ""}`);
    } catch (err) { S.showNotification(err.message, true, 6000); }
    render();
  }

  const DESC = "Recolors the whole app. The layout stays the same.";
  const OLD = /^Colors from a Spicetify theme/; // saved with themes installed before 0.7.0
  const by = (a) => (/spicetify/i.test(a) ? "" : a), title = (n) => n.replace(/\s*\(?\b(for )?spicetify\b\)?[\s-]*/gi, " ").trim() || "Theme";
  // A theme from GitHub, for themes.js
  async function installCommunity(c, scheme, label = c.name) {
    const have = scheme && data.items.find((i) => i.url === c.url);
    const res = have ? { addedId: have.id } : await act("addUrl", { url: c.url, meta: { name: c.name, author: c.author, description: c.description || DESC, type: c.type } });
    if (!res) return;
    if (c.type === "theme" && !(await pickTheme({ id: res.addedId, scheme }))) return;
    S.showNotification(`Installed ${label}`);
    return data;
  }
  // Backup, restore and reset. Saved data is what extensions keep: bookmarks, listening stats, settings.
  const PRE = "spicetube:", saved = () => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith(PRE)));
  async function backup() {
    const file = await S._call("backup").catch((e) => S.showNotification(e.message, true, 6000));
    if (!file) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...file, saved: saved() }, null, 1)], { type: "application/json" }));
    h("a", { href: url, download: `spicetube-backup-${new Date().toLocaleDateString("en-CA")}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10e3);
    S.showNotification("Backup saved to your Downloads folder");
  }
  const ask = (title, text, label, fn, extra) => S.PopupModal.display({ title, content: h("div", {}, h("p", { style: { margin: "0 0 16px" } }, text), extra,
    h("div", { style: { display: "flex", gap: "8px", justifyContent: "flex-end" } }, h("button", { className: "sm-btn", onclick: () => S.PopupModal.hide() }, "Cancel"), h("button", { className: "sm-btn primary", onclick: () => { S.PopupModal.hide(); fn(); } }, label))) });
  const wipe = () => [...Object.keys(saved()), "spicetube-early"].forEach((k) => localStorage.removeItem(k)); // the last one is from install/userscript.mjs
  async function restore(f) {
    let file;
    try { file = JSON.parse(await f.text()); if (file?.spicetube !== 1 || !Array.isArray(file.added)) throw 0; } catch { return S.showNotification("This isn't a Spicetube backup file.", true, 6000); }
    const n = file.added.filter((a) => /\.m?js$/.test(a.file)).length;
    ask("Restore this backup?", `It was made on ${new Date(file.date).toLocaleDateString()} and replaces everything you have in Spicetube now.${n ? ` It contains ${n} extension${n > 1 ? "s" : ""} that ${n > 1 ? "aren't" : "isn't"} built in, so only restore a file you made yourself.` : ""}`, "Restore", async () => {
      if (!(await act("restore", { data: file }))) return;
      wipe();
      for (const [k, v] of Object.entries(file.saved || {})) if (k.startsWith(PRE) && typeof v === "string") localStorage.setItem(k, v);
      location.reload();
    });
  }
  function reset() {
    const all = h("input", { type: "checkbox" });
    ask("Reset the Marketplace?", "This removes every extension, theme and snippet, including code you added yourself. Make a backup first if you might want them back.", "Reset", async () => {
      if (!(await act("reset"))) return;
      if (all.checked) wipe();
      location.reload();
    }, h("label", { style: { display: "flex", gap: "10px", margin: "0 0 20px" } }, all, "Also delete bookmarks, listening stats and extension settings"));
  }
  // Safari's scripts can't reach the phone helper, but a small window can. The helper then deletes the script as well.
  const HELPER = "http://127.0.0.1:38521", SAFARI = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
  const viaWindow = () => new Promise((done) => {
    const w = open(`${HELPER}/uninstall`, "_blank", "width=440,height=240"), start = Date.now();
    let ready = false;
    const end = (ok) => { clearInterval(timer); removeEventListener("message", hear); w?.close(); done(ok); };
    const hear = (e) => {
      if (e.origin !== HELPER || e.source !== w) return;
      if (e.data === "ready") { ready = true; w.postMessage("uninstall", HELPER); } else end(e.data === "done");
    };
    addEventListener("message", hear);
    const timer = setInterval(() => { if (!w || w.closed || (!ready && Date.now() - start > 6000)) end(false); }, 300); // no helper, or an older one
  });
  function uninstall() {
    ask("Uninstall Spicetube?", "This removes Spicetube and its phone helper from this computer, along with your bookmarks, listening stats and settings. Your YouTube Music account and playlists stay as they are. Save a backup first if you might come back.", "Uninstall", async () => {
      const gone = SAFARI && viaWindow(); // first, because Safari only allows windows right after a click
      const r = await S._call("uninstall").catch((e) => S.showNotification(e.message, true, 6000));
      if (!r) return;
      const end = () => { wipe(); location.reload(); };
      if ((r.self && !r.helperLeft) || await gone) return setTimeout(end, 1500);
      wipe();
      const mac = /Mac/.test(navigator.platform), steps = [];
      if (!r.self && !SAFARI) steps.push("Click the Violentmonkey icon in Firefox's toolbar, open its dashboard, and delete Spicetube there.");
      if (SAFARI || (r.helperLeft && mac)) steps.push(h("span", {}, `Paste this into the Terminal app. It removes ${SAFARI ? "Spicetube from Safari and " : ""}the phone helper.`, h("code", { style: { display: "block", margin: "8px 0 0", userSelect: "all" } }, "curl -fsSL https://spicetube.in/install.sh | bash -s uninstall")));
      else if (r.helperLeft) steps.push("Open Windows Settings > Apps, and uninstall Spicetube or Spicetube Connect there. That is the phone helper.");
      S.PopupModal.display({ title: steps.length > 1 ? "Two steps left" : "One step left", content: h("div", {}, steps.map((s) => h("p", { style: { margin: "0 0 16px" } }, s)),
        h("div", { style: { display: "flex", justifyContent: "flex-end" } }, h("button", { className: "sm-btn primary", onclick: end }, "Done"))) });
    });
  }
  function manage() {
    const file = h("input", { type: "file", accept: ".json", ariaLabel: "Backup file", onchange: () => { if (file.files[0]) restore(file.files[0]); file.value = ""; } });
    const btn = (label, fn) => h("button", { className: "sm-btn", style: { alignSelf: "flex-start" }, onclick: fn }, label);
    const bubble = ({ type, currentTarget: b, clientX, clientY }) => {
      const r = b.getBoundingClientRect(), set = (k, v) => b.style.setProperty(k, v);
      set("--t", "0s"); set("--x", `${clientX - r.left}px`); set("--y", `${clientY - r.top}px`); // moves the circle's middle at once, and only its size is animated
      getComputedStyle(b, "::before").clipPath; b.style.removeProperty("--t"); b.classList.toggle("on", type === "pointerenter");
    };
    return h("div", { className: "sm-form" },
      h("h2", {}, "Backup"), h("p", {}, "Saves everything to one file: what you have installed, your theme, code you added, bookmarks, listening stats and extension settings. Use it to set up another computer."), btn("Save a backup", backup),
      h("h2", {}, "Restore"), h("p", {}, "Choose a backup file."), file,
      h("h2", {}, "Reset"), h("p", {}, "Start again if something breaks. If the page is too broken to get here, press Ctrl+Shift+E anywhere in YouTube Music."), btn("Reset…", reset),
      h("h2", {}, "Uninstall"), h("p", {}, "Removes Spicetube and its phone helper from this computer. You'll be asked first."), h("button", { className: "sm-danger", onclick: uninstall, onpointerenter: bubble, onpointerleave: bubble }, "Uninstall Spicetube…"));
  }

  const swatches = (colors) => h("div", { className: "sm-swatches" }, ["main", "card", "text", "button"].map((k) => h("i", { style: { background: `#${colors[k] || "000"}` } })));
  const KINDS = { extension: ["Extensions", "Extension"], theme: ["Themes", "Theme"], snippet: ["Snippets", "Snippet"] };
  function card(i) {
    const err = i.type === "extension" && i.enabled && S._loaded[i.id];
    const status = err === "needs-permission" ? "Needs the Allow User Scripts setting" : err ? `Error: ${err}` : null;
    const scheme = data.theme === i.id && i.schemes?.[data.scheme] ? data.scheme : Object.keys(i.schemes || {})[0];
    const colors = i.schemes?.[scheme], browsing = tab === "browse";
    const removeBtn = i.always ? "" : !i.installed ? null : h("button", { className: "sm-btn", ariaLabel: `Remove ${i.name}`, onclick: () => askRemove(i) }, "Remove");
    return h("div", { className: `sm-card${i.enabled ? " on" : ""}` },
      h("div", { className: "sm-row" }, h("h3", {}, title(i.name)),
        h("span", { className: "sm-end" }, i.enabled && S.Settings.has(i.id) && h("button", { className: "sm-gear", title: "Settings", ariaLabel: `${i.name} settings`, onclick: () => S.Settings.open(i.id) }, icon(GEAR)),
        i.always ? h("small", {}, "Always on") : !browsing && h("button", { className: "sm-switch", role: "switch", "aria-checked": String(i.enabled), ariaLabel: i.name,
          onclick: () => (i.type === "theme" ? pickTheme(i.enabled ? {} : { id: i.id }) : toggle(i)) }))),
      h("p", {}, OLD.test(i.description) ? DESC : i.description),
      status && h("small", { className: "sm-err" }, status),
      colors && h("div", { className: "sm-row" },
        swatches(colors),
        i.installed && h("select", { ariaLabel: "Color scheme", onchange: (e) => pickTheme({ id: i.id, scheme: e.target.value }) },
          Object.keys(i.schemes).map((s) => h("option", { value: s, selected: s === scheme }, s)))),
      h("div", { className: "sm-row" }, h("small", {}, [i.full ? "Full theme" : browsing && KINDS[i.type][1], by(i.author), { cli: i.author === "Spicetube" ? "built in" : "added from Terminal", app: "added by you" }[i.source]].filter(Boolean).join(" · ")),
        h("span", { className: "sm-end" }, data.updates.includes(i.id) && h("button", { className: "sm-btn primary", ariaLabel: `Update ${i.name}`, onclick: async (e) => { e.target.setAttribute("disabled", ""); if (await update(i)) S.showNotification(`Updated ${i.name}`); } }, "Update"),
        removeBtn ?? h("button", { className: "sm-btn primary", ariaLabel: `Install ${i.name}`, onclick: (e) => { e.target.setAttribute("disabled", ""); install(i); } }, "Install"))));
  }

  function addForm() {
    const url = h("input", { placeholder: "https://github.com/user/repo/blob/main/extension.js", ariaLabel: "File link" });
    const name = h("input", { placeholder: "my-extension.js, my-snippet.css or color.ini", ariaLabel: "File name" });
    const code = h("textarea", { placeholder: "Paste code here", spellcheck: false, ariaLabel: "Code" });
    const file = h("input", { type: "file", accept: ".js,.mjs,.css,.ini", ariaLabel: "Choose file", onchange: async () => { const f = file.files[0]; if (f) { name.value = f.name; code.value = await f.text(); } } });
    const btn = (label, fn) => { const b = h("button", { className: "sm-btn primary", style: { alignSelf: "flex-start" }, onclick: async () => { b.setAttribute("disabled", ""); await fn(); b.removeAttribute("disabled"); } }, label); return b; };
    // act() re-renders on failure, which would wipe the form, so call the bridge directly here
    const send = async (op, args) => { let r; try { r = data = await S._call(op, args); } catch (e) { return S.showNotification(e.message, true, 6000); } await added(r); };
    return h("div", { className: "sm-form" },
      h("p", {}, "Extensions can read and control your YouTube Music page while you are signed in. Only add code you trust."),
      h("h2", {}, "From a link"), url, btn("Add from link", () => send("addUrl", { url: url.value.trim() })),
      h("h2", {}, "From a file or pasted code"), file, name, code, btn("Add", () => send("add", { file: name.value.trim(), code: code.value })));
  }

  // enter: the list was just opened, so its cards come in one after another, all within half a second. Never on a redraw, such as after flipping a switch.
  function render(enter) {
    if (!root?.isConnected || !data) return;
    const tabs = { browse: "Browse", installed: `Installed (${data.items.filter((i) => i.installed).length})`, add: "Add your own", manage: "Backup & reset" };
    const lists = tab !== "add" && tab !== "manage", news = data.updates.length;
    if (tab === "browse" && kind === "theme") kind = ""; // those are on the Themes page
    const q = query.toLowerCase();
    const list = [...data.items].sort((a, b) => rank(a) - rank(b)).filter((i) => (tab === "installed" ? i.installed : i.type !== "theme") && (!kind || i.type === kind) && `${i.name} ${i.author} ${i.description || ""}`.toLowerCase().includes(q));
    const needs = !data.canRunUserCode && (tab === "add" || Object.values(S._loaded).includes("needs-permission"));
    const search = h("input", { type: "search", placeholder: "Search", value: query, ariaLabel: "Search", oninput: (e) => { query = e.target.value; render(); root.querySelector("input[type=search]")?.focus(); } });
    const scroll = root.scrollTop;
    root.replaceChildren(h("div", { className: "sm" },
      h("div", { className: "sm-head" }, h("h1", {}, "Marketplace"), h("button", { className: "sm-btn primary", onclick: () => S.CustomApp.open("themes") }, "Themes"), lists && search),
      h("div", { className: "sm-tabs" }, Object.entries(tabs).map(([k, v]) => h("button", { className: k === tab ? "on" : "", onclick: () => { tab = k; render(true); } }, v)),
        lists && h("select", { ariaLabel: "Show", style: { marginLeft: "auto" }, onchange: (e) => { kind = e.target.value; render(); } }, [["", "Everything"], ...Object.entries(KINDS).filter(([k]) => tab === "installed" || k !== "theme").map(([k, v]) => [k, v[0]])].map(([k, v]) => h("option", { value: k, selected: k === kind }, v)))),
      data.storeError && lists && h("div", { className: "sm-note" }, data.storeError, h("button", { className: "sm-btn primary", onclick: (e) => { e.target.setAttribute("disabled", ""); act("state"); } }, "Try again")),
      dirty && h("div", { className: "sm-note" }, "Reload YouTube Music to finish turning off, removing or updating an extension.", h("button", { className: "sm-btn primary", onclick: () => location.reload() }, "Reload")),
      needs && h("div", { className: "sm-note" }, `One step left: extensions only run after you turn on “Allow User Scripts” for Spicetube in Chrome. Then come back here and press ${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+R.`, h("button", { className: "sm-btn primary", onclick: () => S._call("openSettings") }, "Open settings")),
      data.newer && h("div", { className: "sm-note" }, `Spicetube ${data.newer} is available. You have ${data.version}. Download the installer and run it again. Your themes, add-ons and settings stay.`, h("button", { className: "sm-btn primary", onclick: () => open("https://spicetube.in/#update", "_blank", "noopener") }, "Update")),
      news > 0 && lists && h("div", { className: "sm-note" }, `${news} update${news > 1 ? "s" : ""} available.`, h("button", { className: "sm-btn primary", onclick: (e) => { e.target.setAttribute("disabled", ""); updateAll(); } }, "Update all")),
      tab === "installed" && !news && data.items.some((i) => i.installed && i.source !== "cli") && h("p", { style: { margin: "0 0 16px" } }, h("button", { className: "sm-btn", onclick: checkNow }, "Check for updates")),
      tab === "add" ? addForm() : tab === "manage" ? manage() : list.length ? h("div", { className: "sm-grid" }, list.map(card)) : h("p", {}, query || kind ? `Nothing matches.${tab === "browse" ? " Looking for a theme? Press Themes at the top." : ""}` : "Nothing installed yet. Pick something in Browse.")));
    root.scrollTop = scroll;
    if (enter === true) root.querySelectorAll(".sm-card").forEach((c, i) => { c.style.animation = `spicetube-in .18s ${Math.min(i, 20) * 16}ms var(--spicetube-ease) backwards`; c.style.setProperty("--from", "translateY(8px)"); });
  }

  const style = () => document.getElementById("spicetube-marketplace") || document.head.append(h("style", { id: "spicetube-marketplace" }, CSS));
  S._market = { act, pickTheme, installCommunity, title, by, style }; // for themes.js
  S.CustomApp.register({ id: "marketplace", name: "Marketplace", icon: "marketplace", async render(el) {
    style();
    root = el;
    el.append(h("div", { className: "sm" }, "Loading…"));
    await act("state");
    if ((await S._call("catalog").catch(() => null))?.changed && root === el) await act("state"); // new or updated things in the store
  } });
})();
