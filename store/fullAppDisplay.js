// NAME: Full App Display
// AUTHOR: Spicetube
// DESCRIPTION: Full-screen now playing view with large artwork, a blurred background and controls. Button in the player bar, or press T. Right-click the button for settings.
(() => {
  const { h, icon, Player, Playbar, Settings } = Spicetube, ID = "bundled/fullAppDisplay.js";
  let view = null;
  document.head.append(h("style", {}, `
  /* Equal rows above and below keep the cover in the middle. In a short window the lower row takes what the controls need, and the cover moves up. */
  .fad{position:fixed;inset:0;z-index:50;display:grid;grid-template:minmax(0,1fr) auto minmax(auto,1fr)/minmax(0,1fr);gap:3vh 5vw;padding:0 5vw;box-sizing:border-box;text-align:center;color:#fff;background:#111;font-family:Roboto,sans-serif;overflow:hidden}
  .fad-bg{position:absolute;inset:0;width:100%;height:100%}.fad>*:not(.fad-bg){position:relative}
  .fad-art{grid-area:2/1;place-self:center;width:calc(max(80px,min(46vh,100vh - 400px,70vw))*var(--fad-size,1));aspect-ratio:1;object-fit:cover;border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.6)}
  .fad-info{grid-area:3/1;justify-self:center;width:min(100%,480px);padding-bottom:24px}
  .fad h1{font-size:clamp(20px,3.6vh,40px);line-height:1.15;margin:0 0 6px;font-weight:800;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  .fad p{font-size:clamp(14px,2.2vh,22px);margin:0 0 4px;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fad input{appearance:none;width:100%;height:4px;margin:16px 0 8px;border-radius:2px;color:inherit;background:linear-gradient(currentColor,currentColor) 0/var(--v,0%) 100% no-repeat,rgba(128,128,128,.5);cursor:pointer}
  .fad input::-webkit-slider-thumb{appearance:none;width:13px;height:13px;border-radius:50%;background:currentColor}.fad input::-moz-range-thumb{width:13px;height:13px;border:0;border-radius:50%;background:currentColor}
  .fad-time{display:flex;justify-content:space-between;font-size:13px;opacity:.8}
  .fad-row{display:flex;gap:14px;align-items:center;justify-content:center}.fad-row .spicetube-btn{color:inherit;min-width:52px;height:52px;border-radius:26px}.fad-row svg{width:34px;height:34px}
  .fad-vol{display:flex;align-items:center;gap:8px;width:min(100%,230px);margin:0 auto}.fad-vol input{margin:0}.fad-vol .spicetube-btn{color:inherit;flex:none}
  .fad-close{position:absolute!important;top:20px;right:24px;color:inherit!important}
  /* This view has its own controls, so the player bar goes away under it */
  html.fad-open :is(ytmusic-player-bar,ytmusic-miniplayer,#player-bar-background,#x#x){visibility:hidden!important}
  /* With Synced Lyrics: cover and controls on the left, lyrics on the right, or below in a narrow window */
  .fad>.lyr{grid-area:1/2/4/3}.fad:has(.lyr){grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fad:has(.lyr) .fad-art{max-width:36vw}
  @media(max-width:800px){.fad:has(.lyr){grid-template:auto auto minmax(0,1fr)/minmax(0,1fr);padding-top:4vh}.fad:has(.lyr) .fad-art{grid-area:1/1;width:20vh;max-width:none}.fad:has(.lyr) .fad-info{grid-area:2/1}.fad>.lyr{grid-area:3/1}}`));
  const cfg = Settings.register(ID, { title: "Full App Display", onChange: () => view?.look(), fields: [
    { key: "bg", label: "Background", type: "select", value: "cover", options: { cover: "Blurred cover", theme: "Theme color", black: "Black" } },
    { key: "dim", label: "Background brightness", type: "range", min: 10, max: 90, step: 5, value: 45, unit: "%" },
    { key: "size", label: "Cover size", type: "range", min: 50, max: 120, step: 5, value: 100, unit: "%" },
    { key: "album", label: "Show the album name", type: "toggle", value: true },
  ] });
  const b = (label, ic, fn) => h("button", { className: "spicetube-btn", ariaLabel: label, title: label, onclick: fn }, icon(ic));
  function open() {
    // Blurred once at 480x270 and stretched. A live full-screen blur is redrawn whenever something above it moves.
    const bg = h("canvas", { className: "fad-bg", width: 480, height: 270 }), art = h("img", { className: "fad-art", alt: "", onload: () => {
      const c = bg.getContext("2d");
      c.filter = `blur(37px) brightness(${cfg.dim / 100})`; c.drawImage(art, -90, -195, 660, 660);
    } }), title = h("h1"), artist = h("p"), album = h("p", { style: { opacity: ".6" } });
    const look = () => {
      bg.style.display = cfg.bg === "cover" ? "" : "none"; bg.style.filter = "";
      el.style.background = cfg.bg === "theme" ? "var(--spice-main)" : cfg.bg === "black" ? "#000" : "";
      el.style.color = cfg.bg === "theme" ? "var(--spice-text)" : "";
      el.style.setProperty("--fad-size", cfg.size / 100); album.style.display = cfg.album ? "" : "none";
      if (art.complete && art.naturalWidth) art.onload();
    };
    const bar = h("input", { type: "range", min: 0, max: 1000, ariaLabel: "Seek" }), cur = h("span"), dur = h("span");
    const fill = (el) => el.style.setProperty("--v", `${(el.value / el.max) * 100}%`);
    const play = b("Play or pause", "play", () => Player.togglePlay());
    let dragging = false;
    bar.oninput = () => { dragging = true; fill(bar); }; bar.onchange = () => { Player.seek(bar.value / 1000 * Player.getDuration()); dragging = false; };
    const vol = h("input", { type: "range", min: 0, max: 100, ariaLabel: "Volume", oninput: () => { Player.setVolume(vol.value / 100); loud(); } });
    const mute = b("Mute", "", () => { Player.toggleMute(); loud(); });
    let quiet = null;
    const loud = () => {
      const q = Player.getMute() || !Player.getVolume();
      if (!vol.matches(":active")) vol.value = q ? 0 : Player.getVolume() * 100;
      fill(vol);
      if (q === quiet) return;
      quiet = q; mute.title = mute.ariaLabel = q ? "Unmute" : "Mute";
      mute.replaceChildren(icon(`<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3z${q ? "M21 9.400 19.600 8 17.500 10.100 15.400 8 14 9.400l2.100 2.100L14 13.600 15.400 15l2.100-2.100L19.600 15l1.400-1.400-2.100-2.100z" : "M16.500 12A4.500 4.500 0 0 0 14 8v8a4.500 4.500 0 0 0 2.500-4zM14 3.200v2.100a7 7 0 0 1 0 13.400v2.100a9 9 0 0 0 0-17.600z"}"/></svg>`));
    };
    const el = h("div", { className: "fad", role: "dialog", ariaLabel: "Full App Display" }, bg, art,
      h("div", { className: "fad-info" }, title, artist, album, bar, h("div", { className: "fad-time" }, cur, dur),
        h("div", { className: "fad-row" }, b("Previous", "back", () => Player.back()), play, b("Next", "next", () => Player.next())),
        h("div", { className: "fad-vol" }, mute, vol)),
      h("button", { className: "spicetube-round fad-close", ariaLabel: "Close", onclick: close }, icon("x")));
    const song = () => {
      const i = Player.data?.item; if (!i) return;
      const url = i.metadata.image_url || `https://i.ytimg.com/vi/${i.id}/hqdefault.jpg`;
      art.src = url;
      title.textContent = i.name; artist.textContent = i.metadata.artist_name; album.textContent = i.metadata.album_title;
    };
    const state = () => { document.documentElement.classList.toggle("spicetube-paused", !Player.isPlaying()); play.replaceChildren(icon(Player.isPlaying() ? "pause" : "play")); };
    const progress = () => { if (!dragging) bar.value = Player.getProgressPercent() * 1000; fill(bar); cur.textContent = Player.formatTime(Player.getProgress()); dur.textContent = Player.formatTime(Player.getDuration()); loud(); };
    song(); state(); progress(); look();
    Player.addEventListener("songchange", song); Player.addEventListener("onplaypause", state); Player.addEventListener("onprogress", progress);
    view = { el, look, off() { Player.removeEventListener("songchange", song); Player.removeEventListener("onplaypause", state); Player.removeEventListener("onprogress", progress); } };
    document.body.append(el); document.documentElement.classList.add("fad-open");
    // The whole screen, without the browser's tabs. Where the browser refuses, the view fills the window.
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => view || document.exitFullscreen()).catch(() => {});
  }
  function close() {
    view?.off(); view?.el.remove(); view = null;
    document.documentElement.classList.remove("spicetube-paused", "fad-open");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); // otherwise YouTube Music's own full-screen page is left behind
  }
  document.addEventListener("fullscreenchange", () => { if (view && !document.fullscreenElement) close(); }); // Esc leaves full screen without telling the page which key it was
  const toggle = () => (view ? close() : open());
  addEventListener("keydown", (e) => { if (view && e.key === "Escape") { e.stopImmediatePropagation(); close(); } }, true);
  // Not the full screen corners: Spotify Player Bar has a button with those right next to it
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M21 11V3h-8l3.290 3.290-10 10L3 13v8h8l-3.290-3.290 10-10z"/></svg>';
  Settings.attach(new Playbar.Button("Full App Display", ICON, toggle).element, ID);
  Spicetube.Keyboard.registerShortcut("t", toggle);
})();
