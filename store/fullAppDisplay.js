// NAME: Full App Display
// AUTHOR: Spicetube
// DESCRIPTION: Full-window now playing view with large artwork, a blurred background and controls. Button in the top bar, or press T. Right-click the button for settings.
(() => {
  const { h, icon, Player, Topbar, Settings } = Spicetube, ID = "bundled/fullAppDisplay.js";
  let view = null;
  document.head.append(h("style", {}, `
  .fad{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;gap:6vw;color:#fff;background:#111;font-family:Roboto,sans-serif;overflow:hidden}
  .fad-bg{position:absolute;inset:0;width:100%;height:100%}
  .fad>*:not(.fad-bg){position:relative}.fad-art{width:min(46vw,68vh);aspect-ratio:1;object-fit:cover;border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.6)}
  .fad-info{width:min(38vw,560px)}.fad h1{font-size:clamp(28px,4vw,60px);line-height:1.1;margin:0 0 14px;font-weight:800;overflow-wrap:anywhere}
  .fad p{font-size:clamp(16px,1.6vw,24px);margin:0 0 6px;opacity:.85}.fad-row{display:flex;gap:14px;align-items:center;margin-top:26px}
  .fad-row .spicetube-btn{color:#fff;min-width:52px;height:52px;border-radius:26px}.fad-row svg{width:34px;height:34px}
  .fad input{width:100%;accent-color:#fff;margin-top:26px}.fad-time{display:flex;justify-content:space-between;font-size:13px;opacity:.8}
  .fad-close{position:absolute!important;top:20px;right:24px;color:#fff!important}
  /* The player bar stays visible below, so the view's own controls are only needed when there is no bar */
  .fad.fad-bar{flex-direction:column;gap:min(4vh,36px);text-align:center}.fad-bar :is(input,.fad-time,.fad-row){display:none}
  .fad-bar .fad-art{width:min(60vh,70vw)}.fad-bar .fad-info{width:80vw}.fad-bar h1{font-size:clamp(24px,4.6vh,52px);margin-bottom:6px}.fad-bar p{font-size:clamp(15px,2.3vh,24px);margin:0}
  .fad.fad-under,.fad.fad-under:has(.lyr){padding-bottom:110px;box-sizing:border-box}
  /* With Synced Lyrics: cover and controls on the left, lyrics on the right */
  .fad:has(.lyr){display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr) minmax(0,1fr);gap:3vh 5vw;padding:7vh 6vw;box-sizing:border-box}
  .fad:has(.lyr) .fad-art{width:min(48vh,36vw);place-self:end center}.fad:has(.lyr) .fad-info{width:min(100%,520px);justify-self:center;text-align:center}.fad:has(.lyr) h1{font-size:clamp(20px,3.6vh,40px);margin-bottom:8px}.fad:has(.lyr) :is(input,.fad-row){margin-top:14px}.fad:has(.lyr) .fad-row{justify-content:center}
  .fad>.lyr{grid-area:1/2/3/3}
  /* Equal rows above and below keep the cover in the middle of the screen */
  @media(min-width:801px){.fad.fad-bar:has(.lyr){grid-template-rows:minmax(0,1fr) auto minmax(0,1fr);padding-block:0}.fad-bar:has(.lyr) .fad-art{grid-area:2/1;place-self:center}.fad-bar:has(.lyr) .fad-info{grid-area:3/1;align-self:start}.fad-bar>.lyr{grid-area:1/2/4/3;box-sizing:border-box;padding-block:7vh 110px}}
  @media(max-width:800px){.fad:has(.lyr){grid-template:22vh auto minmax(0,1fr)/minmax(0,1fr);padding:4vh 6vw}.fad:has(.lyr) .fad-art{width:22vh}.fad>.lyr{grid-area:3/1}.fad{flex-direction:column;gap:24px}.fad-art{width:min(70vw,45vh)}.fad-info{width:80vw}}`));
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
      art.style.scale = cfg.size / 100; album.style.display = cfg.album ? "" : "none";
      if (art.complete && art.naturalWidth) art.onload();
    };
    const bar = h("input", { type: "range", min: 0, max: 1000, ariaLabel: "Seek" }), cur = h("span"), dur = h("span");
    const play = b("Play or pause", "play", () => Player.togglePlay());
    let dragging = false;
    bar.oninput = () => { dragging = true; }; bar.onchange = () => { Player.seek(bar.value / 1000 * Player.getDuration()); dragging = false; };
    const el = h("div", { className: "fad", role: "dialog", ariaLabel: "Full App Display" }, bg, art,
      h("div", { className: "fad-info" }, title, artist, album, bar, h("div", { className: "fad-time" }, cur, dur),
        h("div", { className: "fad-row" }, b("Previous", "back", () => Player.back()), play, b("Next", "next", () => Player.next()))),
      h("button", { className: "spicetube-round fad-close", ariaLabel: "Close", onclick: close }, icon("x")));
    const song = () => {
      const i = Player.data?.item; if (!i) return;
      const url = i.metadata.image_url || `https://i.ytimg.com/vi/${i.id}/hqdefault.jpg`;
      art.src = url;
      title.textContent = i.name; artist.textContent = i.metadata.artist_name; album.textContent = i.metadata.album_title;
    };
    const state = () => { document.documentElement.classList.toggle("spicetube-paused", !Player.isPlaying()); play.replaceChildren(icon(Player.isPlaying() ? "pause" : "play")); };
    const progress = () => { if (!dragging) bar.value = Player.getProgressPercent() * 1000; cur.textContent = Player.formatTime(Player.getProgress()); dur.textContent = Player.formatTime(Player.getDuration()); };
    const place = () => {
      const r = (Spicetube.$("ytmusic-miniplayer") || Spicetube.$("ytmusic-app-layout>ytmusic-player-bar"))?.getBoundingClientRect(), has = !!r?.height && r.top < innerHeight - 20;
      const under = has && document.documentElement.classList.contains("spb-fs"); // in full screen, Spotify Player Bar draws its controls on top of this view
      el.style.bottom = `${has && !under ? innerHeight - r.top : 0}px`; el.classList.toggle("fad-bar", has); el.classList.toggle("fad-under", under);
    };
    song(); state(); progress(); place(); look();
    const timer = setInterval(place, 250); addEventListener("resize", place);
    Player.addEventListener("songchange", song); Player.addEventListener("onplaypause", state); Player.addEventListener("onprogress", progress);
    view = { el, look, off() { clearInterval(timer); removeEventListener("resize", place); Player.removeEventListener("songchange", song); Player.removeEventListener("onplaypause", state); Player.removeEventListener("onprogress", progress); } };
    document.body.append(el);
  }
  function close() {
    view?.off(); view?.el.remove(); view = null;
    document.documentElement.classList.remove("spicetube-paused");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); // otherwise YouTube Music's own full-screen page is left behind
  }
  const toggle = () => (view ? close() : open());
  addEventListener("keydown", (e) => { if (view && e.key === "Escape") { e.stopImmediatePropagation(); close(); } }, true);
  Settings.attach(new Topbar.Button("Full App Display", "fullscreen", toggle).element, ID);
  Spicetube.Keyboard.registerShortcut("t", toggle);
})();
