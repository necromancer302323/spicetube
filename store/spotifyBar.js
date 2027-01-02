// NAME: Spotify Player Bar
// AUTHOR: Spicetube
// DESCRIPTION: Rearranges the player bar like Spotify's. Song and like button on the left, controls above the progress bar in the middle, your extension buttons, the now playing arrow, volume and full screen on the right.
(() => {
  const { h, icon, Player } = Spicetube, root = document.documentElement;
  const { $ } = Spicetube;
  const svg = (d) => icon(`<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path fill-rule="evenodd" d="${d}"/></svg>`);
  const HEART = "M16.500 3c-1.740 0-3.410.81-4.500 2.090C10.910 3.810 9.240 3 7.500 3 4.420 3 2 5.420 2 8.500c0 3.780 3.400 6.860 8.550 11.540L12 21.350l1.450-1.320C18.600 15.360 22 12.280 22 8.500 22 5.420 19.580 3 16.500 3zm-4.400 15.550l-.1.1-.1-.1C7.140 14.240 4 11.390 4 8.500 4 6.500 5.500 5 7.500 5c1.540 0 3.040.99 3.570 2.360h1.870C13.460 5.990 14.960 5 16.500 5c2 0 3.500 1.500 3.500 3.500 0 2.890-3.140 5.740-7.900 10.050z", LIKED = "M12 21.350l-1.450-1.320C5.400 15.360 2 12.280 2 8.500 2 5.420 4.420 3 7.500 3c1.740 0 3.410.81 4.500 2.090C13.090 3.810 14.760 3 16.500 3 19.580 3 22 5.420 22 8.500c0 3.780-3.400 6.860-8.550 11.540L12 21.350z";
  const UP = "M7 14l5-5 5 5H7z"; // the arrow YouTube Music uses
  // YouTube Music has two player bars and picks one per account: ytmusic-miniplayer (new, B) and ytmusic-player-bar (older, OLD).
  // Narrow windows keep its own compact bar.
  // After a very narrow window, a second, hidden ytmusic-player-bar stays behind inside the now playing page. Only the one directly in the layout is real.
  const OLD = "html.spb ytmusic-app-layout>ytmusic-player-bar", ANY = "html.spb :is(ytmusic-miniplayer, ytmusic-app-layout>ytmusic-player-bar)";
  const B = "html.spb ytmusic-miniplayer:not(.ytMusicMiniPlayerHostSmallViewport)";
  const style = h("style", {}, `
  .spb-el{display:none!important}
  ${B} .spb-el{display:inline-flex!important}
  ${B}{--spb-w:min(34%,620px);grid-template-columns:minmax(0,1fr) calc(var(--spb-w) + 100px) minmax(0,1fr)!important;column-gap:12px!important}
  ${B} .ytMusicMiniPlayerTrackInfo{flex:0 1 auto;width:auto;container-type:normal}
  ${ANY} .spb-like{flex:none;color:var(--spice-subtext)!important}${ANY} .spb-like.active{color:var(--spice-button,#f03)!important}
  ${B} .ytMusicMiniPlayerMiddleSection{align-self:start;padding-top:8px}
  ${B} .ytmusicPlayerControlsMainControls{gap:12px}
  ${B} .ytmusicPlayerControlsControlButton button{width:32px;height:32px;padding:4px}
  ${B} .ytmusicPlayerControlsPlayPauseButton button{background:var(--spice-text)!important;color:var(--spice-on-text,var(--spice-main))!important}
  ${B} .ytmusicPlayerControlsPlayPauseButton button:hover{transform:scale(1.05)}
  ${B} .ytMusicMiniPlayerProgressBarWrapper{top:auto;bottom:12px;left:50%;width:var(--spb-w);height:12px;transform:translateX(-50%);display:flex;align-items:center}
  ${B} .ytMusicMiniPlayerProgressBar{height:4px;border-radius:2px;--yt-sys-color-baseline--static-brand-red:var(--spice-text)!important;--yt-sys-color-baseline--static-magenta:var(--spice-text)!important}
  ${B} .ytMusicMiniPlayerProgressBar:is(:hover,:active,:focus-visible){--yt-sys-color-baseline--static-brand-red:var(--spice-button)!important;--yt-sys-color-baseline--static-magenta:var(--spice-button)!important}
  ${B} .ytMusicMiniPlayerProgressBar::-webkit-slider-thumb{margin-top:-4px!important;opacity:0;background-color:var(--spice-text)!important}
  ${B} .ytMusicMiniPlayerProgressBar:is(:hover,:active,:focus-visible)::-webkit-slider-thumb{opacity:1}
  ${B} .spb-time{position:absolute;bottom:10px}
  ${ANY} .spb-time{flex:none;height:16px;align-items:center;width:44px;font:12px Roboto,sans-serif;font-variant-numeric:tabular-nums;color:var(--spice-subtext);cursor:default}
  ${B} .spb-now{right:calc(50% + var(--spb-w)/2 + 8px);justify-content:flex-end}${B} .spb-total{left:calc(50% + var(--spb-w)/2 + 8px)}
  ${B} .ytMusicMiniPlayerRightSection{gap:4px}
  ${B} :is(.ytMusicMiniPlayerActionBar,.ytMusicMiniPlayerVolumePopup,.ytMusicMiniPlayerTimeInfo){display:none!important}
  ${B} .ytMusicMiniPlayerRightSection button.ytSpecButtonShapeNextTonal{background:transparent}
  html.spb:not(.spicetube-fold) .spicetube-playbar{margin:0}${ANY} .spb-queue svg{width:28px;height:28px;transition:transform .2s var(--spicetube-ease)}${ANY} .spb-queue.spb-open svg{transform:rotate(180deg)}
  ${ANY} .spb-queue{order:1}${B} .ytMusicMiniPlayerVolumeWrapper{order:3}${ANY} .spb-volbox{order:4}${ANY} .spb-full{order:5}${B} .ytMusicMiniPlayerMenuButton{order:6}
  ${ANY} .spb-vol{appearance:none;width:92px;height:4px;margin:0;border-radius:2px;cursor:pointer;background:linear-gradient(to right,var(--spb-fill,var(--spice-text)) var(--v,0%),rgba(var(--spice-rgb-text),.25) var(--v,0%))}
  ${ANY} .spb-vol:is(:hover,:focus-visible){--spb-fill:var(--spice-button)}
  ${ANY} .spb-vol::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:var(--spice-text);opacity:0}${ANY} .spb-vol:is(:hover,:focus-visible)::-webkit-slider-thumb{opacity:1}
  ${ANY} .spb-vol:focus-visible{outline:2px solid var(--spice-text);outline-offset:6px}
  ${ANY} .spb-volbox{position:relative;align-items:center;height:48px;margin:0 8px 0 0!important}
  .spb-pct{position:absolute;left:calc(6px + (100% - 12px)*var(--p,0)/100);bottom:calc(50% + 11px);transform:translateX(-50%);padding:3px 7px;border-radius:6px;background:var(--spice-card);box-shadow:0 2px 10px rgba(0,0,0,.5);font:500 12px/14px Roboto,sans-serif;font-variant-numeric:tabular-nums;color:var(--spice-text);white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .15s}
  .spb-pct.on{opacity:1}
  @media (min-width:1101px){${ANY} .spicetube-playbar [data-volume-percent]{display:none!important}}
  @media (min-width:700px){
  ${OLD} .spb-el{display:inline-flex!important}
  ${OLD}{--spb-w:min(38%,720px);display:grid!important;grid-template-columns:minmax(0,1fr) var(--spb-w) minmax(0,1fr)!important;grid-template-areas:none!important;column-gap:12px!important}
  ${OLD} :is(.left-controls,#progress-bar,#hover-time-info,#volume-slider,#like-button-renderer,.repeat,.shuffle,.expand-button,.toggle-player-page-button,#expanding-menu){display:none!important}
  ${OLD} .middle-controls{grid-column:1;grid-row:1;justify-content:flex-start;min-width:0;width:auto!important;padding:0 0 0 16px;box-sizing:border-box}
  ${OLD} .middle-controls>.content-info-wrapper{flex:0 1 auto;min-width:0;margin-right:4px}
  ${OLD} .middle-controls-buttons{flex:none;margin:0}
  ${OLD} .right-controls{grid-column:3;grid-row:1;min-width:0;width:auto!important;padding:0 16px 0 0;box-sizing:border-box;justify-content:flex-end}
  ${OLD} .right-controls-buttons{display:flex!important;flex:1 1 0;min-width:0;width:auto!important;align-items:center;justify-content:flex-end;gap:4px;margin:0!important;padding:0!important}
  ${OLD} .right-controls-buttons>*{margin:0!important;flex:none}
  ${OLD} .right-controls-buttons .volume{display:inline-block!important;order:3}
  ${OLD} .spb-mid{grid-column:2;grid-row:1;align-self:center;flex-direction:column;gap:4px;min-width:0;cursor:default}
  }
  .spb-mid>div{display:flex;align-items:center;justify-content:center;gap:8px;width:100%}.spb-mid .spb-row{gap:14px}
  .spb-mid .spb-play{width:32px;height:32px;padding:0;border-radius:50%;background:var(--spice-text);color:var(--spice-on-text,var(--spice-main))}.spb-mid .spb-play:hover{background:var(--spice-text);transform:scale(1.05)}
  .spb-mid .spb-now{justify-content:flex-end}
  .spb-one::after{content:"1";position:absolute;right:1px;top:1px;font:700 9px Roboto,sans-serif}
  .spb-seek{appearance:none;flex:1;min-width:0;height:4px;margin:0;border-radius:2px;cursor:pointer;background:linear-gradient(to right,var(--spb-fill,var(--spice-text)) var(--v,0%),rgba(var(--spice-rgb-text),.25) var(--v,0%))}
  .spb-seek:is(:hover,:active,:focus-visible){--spb-fill:var(--spice-button)}.spb-seek:focus-visible{outline:2px solid var(--spice-text);outline-offset:6px}
  .spb-seek::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:var(--spice-text);opacity:0}.spb-seek:is(:hover,:active,:focus-visible)::-webkit-slider-thumb{opacity:1}
  /* YouTube Music always leaves 12px for a scrollbar. 100% leaves room only when there is one. */
  html.spb ytmusic-app-layout>[slot="player-bar"]{width:100%!important}
  html.spb .exit-fullscreen-button{display:none!important}
  html.spb ytmusic-app-layout[player-fullscreened] #movie_player video{object-fit:contain!important}
  html.spb-fs .spicetube-app:not(:has(.lyr-page)){visibility:hidden} /* an open Marketplace would cover the view */
  .spb-stage{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:min(4vh,36px);padding:4vh 6vw calc(72px + 5vh);box-sizing:border-box;overflow:hidden;background:#111;color:#fff;font-family:Roboto,sans-serif;text-align:center}
  .spb-stage[hidden],body:has(.fad) .spb-stage{display:none!important}.spb-stage>*{position:relative}
  .spb-stage>canvas{position:absolute;inset:0;width:100%;height:100%}
  .spb-stage img{width:min(62vh,70vw);aspect-ratio:1;object-fit:cover;border-radius:12px;box-shadow:0 24px 80px rgba(0,0,0,.6)}
  .spb-stage b,.spb-stage span{display:block;max-width:80vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.spb-stage b{font-size:clamp(24px,4.6vh,52px);line-height:1.2}.spb-stage span{font-size:clamp(15px,2.3vh,24px);opacity:.75;margin-top:4px}
  /* With Synced Lyrics: cover and title on the left, lyrics on the right */
  .spb-stage:has(.lyr){display:grid;grid-template:minmax(0,1fr) auto minmax(0,1fr)/minmax(0,1fr) minmax(0,1fr);gap:3vh 5vw;padding-block:0}.spb-stage[hidden]:has(.lyr){display:none}
  .spb-stage:has(.lyr) img{width:min(48vh,38vw);place-self:center}.spb-stage:has(.lyr)>div{min-width:0;align-self:start}.spb-stage:has(.lyr) :is(b,span){max-width:42vw}.spb-stage:has(.lyr) b{font-size:clamp(20px,3.6vh,40px)}
  .spb-stage>.lyr{grid-area:1/2/4/3;box-sizing:border-box;padding-block:7vh 110px}.spb-stage:has(.lyr)>img{grid-area:2/1}.spb-stage:has(.lyr)>div{grid-area:3/1} /* equal rows above and below keep the cover in the middle */
  /* Full screen: only previous, play, next and the progress bar */
  html.spb.spb-fs :is(#x,ytmusic-miniplayer,ytmusic-player-bar){z-index:51!important;background:linear-gradient(transparent,rgba(0,0,0,.45))!important;border:0!important;box-shadow:none!important}html.spb.spb-fs #player-bar-background:not(#x){background:transparent!important}
  html.spb.spb-fs :is(.ytMusicMiniPlayerLeftSection,.ytMusicMiniPlayerRightSection,.ytmusicPlayerControlsShuffleButton,.ytmusicPlayerControlsRepeatButton,.spb-extra,ytmusic-player-bar .left-controls,ytmusic-player-bar .middle-controls,ytmusic-player-bar .right-controls),html.spb.spb-fs :is(.ytMusicMiniPlayerLeftSection,.ytMusicMiniPlayerRightSection,ytmusic-player-bar .middle-controls,ytmusic-player-bar .right-controls) *{visibility:hidden!important}
  .spb-stage>.spb-close{position:absolute;top:20px;right:24px;color:#fff}
  :is(.fad-close,.spb-close,.lyr-btn){transition:opacity .3s}html.spb-fs.spb-idle{cursor:none}html.spb-fs.spb-idle :is(.fad,.spb-stage,.spb-stage *,.fad *){cursor:none}html.spb-fs.spb-idle :is(.fad-close,.spb-close,.lyr-btn):not(:focus-visible){opacity:0}
  @media (max-width:1100px){${B}{--spb-w:30%}${ANY} .spb-volbox{display:none!important}}`);
  // Clicks on empty parts of the real bar open and close the now playing page, so ours must not bubble
  const btn = (cls, label, d, onclick) => h("button", { type: "button", className: `spicetube-btn spb-el ${cls}`, title: label, ariaLabel: label, onclick: (e) => { e.stopPropagation(); onclick(); } }, svg(d));
  const like = btn("spb-like", "Like", HEART, () => { clicked = Date.now(); Player.toggleHeart(); setTimeout(update, 300); });
  const text = (el, s) => { if (el.textContent !== s) el.textContent = s; }; // writing the same text again would still cost a layout
  const now = h("span", { className: "spb-el spb-time spb-now" }), total = h("span", { className: "spb-el spb-time spb-total" });
  const queue = btn("spb-queue", "Open now playing", UP, async () => {
    if ($(".fad")) { // Full App Display covers the page, so close it first
      $(".fad-close").click();
      await new Promise((r) => setTimeout(r, 600));
      if ($("ytmusic-app-layout").hasAttribute("player-page-open")) return;
    } else if (document.fullscreenElement) { // the queue is on the now playing page, which full screen hides
      await document.exitFullscreen();
      await new Promise((r) => setTimeout(r, 600));
      if ($("ytmusic-app-layout").hasAttribute("player-page-open")) return;
    }
    ($("ytmusic-miniplayer") || $("ytmusic-app-layout>ytmusic-player-bar .toggle-player-page-button")).click();
  });
  const vol = h("input", { type: "range", min: 0, max: 100, className: "spb-vol", ariaLabel: "Volume", onclick: (e) => e.stopPropagation(), oninput: () => { Player.setVolume(vol.value / 100); if (vol.value === "0") Player.setMute(true); paint(+vol.value); flash(); } });
  // The volume in %, shown above the handle only while it moves
  const pct = h("span", { className: "spb-pct", ariaHidden: "true" }), volbox = h("div", { className: "spb-el spb-volbox", onclick: (e) => e.stopPropagation() }, pct, vol);
  let hide = 0;
  const flash = () => { pct.classList.add("on"); clearTimeout(hide); hide = setTimeout(() => vol.matches(":active") ? flash() : pct.classList.remove("on"), 900); };
  volbox.addEventListener("wheel", (e) => { e.preventDefault(); if (!e.deltaY) return; Player.setVolume(Player.getVolume() + (e.deltaY < 0 ? 0.01 : -0.01)); update(); flash(); }, { passive: false });
  const paint = (v) => { if (pct.textContent === `${v}%`) return; vol.style.setProperty("--v", `${v}%`); pct.style.setProperty("--p", v); pct.textContent = `${v}%`; };
  // Uses the Full App Display view when that extension is on
  const fad = () => $('.spicetube-buttons [aria-label="Full App Display"]');
  let opened = false;
  const full = btn("spb-full", "Full screen", "M5 5h5v2H7v3H5V5zm9 0h5v5h-2V7h-3V5zM5 14h2v3h3v2H5v-5zm12 0h2v5h-5v-2h3v-3z", () => {
    full.blur(); // no focus ring left behind when Esc is pressed later
    if (document.fullscreenElement) return document.exitFullscreen();
    root.requestFullscreen().then(() => { if (!$(".fad") && fad()) { fad().click(); opened = true; } }).catch(() => {});
  });
  // Full screen without Full App Display: YouTube Music crops the cover to fill the screen, so show all of it instead. Videos stay as they are.
  // The backdrop is blurred once at 480x270 and stretched. A full-screen CSS blur is heavy enough to stop parts of the bar from drawing.
  const backdrop = h("canvas", { width: 480, height: 270 }), cover = h("img", { alt: "", onload: () => {
    const c = backdrop.getContext("2d");
    c.filter = "blur(37px) brightness(.45)";
    c.drawImage(cover, -90, -195, 660, 660);
  } }), name = h("b"), artist = h("span");
  const stage = h("div", { className: "spb-stage", hidden: true }, backdrop, cover, h("div", {}, name, artist), h("button", { type: "button", className: "spicetube-round spb-close", title: "Exit full screen", ariaLabel: "Exit full screen", onclick: (e) => { e.stopPropagation(); document.exitFullscreen(); } }, icon("x")));
  // In full screen, the corner buttons and the pointer fade away until the mouse moves
  let idle = 0;
  const awake = () => { root.classList.remove("spb-idle"); clearTimeout(idle); if (document.fullscreenElement) idle = setTimeout(() => root.classList.add("spb-idle"), 2500); };
  const EXIT = "M10 5v5H5V8h3V5h2zm4 0h2v3h3v2h-5V5zM5 14h5v5H8v-3H5v-2zm9 0h5v2h-3v3h-2v-5z", ENTER = "M5 5h5v2H7v3H5V5zm9 0h5v5h-2V7h-3V5zM5 14h2v3h3v2H5v-5zm12 0h2v5h-5v-2h3v-3z";
  function drawStage() {
    root.classList.toggle("spb-fs", !!document.fullscreenElement);
    const on = !!document.fullscreenElement, i = Player.data?.item, box = $("ytmusic-player#player");
    if (full.classList.contains("on") !== on) { full.classList.toggle("on", on); full.replaceChildren(svg(on ? EXIT : ENTER)); full.title = full.ariaLabel = on ? "Exit full screen" : "Full screen"; }
    stage.hidden = !(on && i && box && i.metadata["media.type"] === "audio" && i.metadata.is_advertisement !== "true");
    if (stage.hidden) return;
    put(stage, document.body); // not inside the player: its rounded corners make every full-screen frame much slower to draw
    if (stage.dataset.id === i.id) return;
    stage.dataset.id = i.id;
    const url = i.metadata.image_url || `https://i.ytimg.com/vi/${i.id}/hqdefault.jpg`;
    cover.src = url;
    name.textContent = i.name; artist.textContent = i.metadata.artist_name;
  }
  const onFull = () => { drawStage(); awake(); update(); if (!document.fullscreenElement && opened) { opened = false; if ($(".fad")) fad()?.click(); } };
  // The older bar has no centre group, so it gets this one
  const plain = (label, name, onclick, cls = "") => h("button", { type: "button", className: `spicetube-btn ${cls}`, title: label, ariaLabel: label, onclick }, icon(name, 22));
  const shuffle = plain("Shuffle", "shuffle", () => $("ytmusic-app-layout>ytmusic-player-bar .shuffle").click(), "spb-extra"), repeat = plain("Repeat", "repeat", () => { Player.toggleRepeat(); setTimeout(update, 100); }, "spb-extra");
  const play = plain("Play", "play", () => { Player.togglePlay(); setTimeout(update, 100); }, "spb-play");
  const seek = h("input", { type: "range", min: 0, max: 1, step: 1000, className: "spb-seek", ariaLabel: "Seek", oninput: () => fill(), onchange: () => Player.seek(Math.max(2, +seek.value)) });
  const fill = () => { seek.style.setProperty("--v", `${(seek.value / seek.max) * 100}%`); text(now, Player.formatTime(+seek.value)); };
  const times = h("div"), mid = h("div", { className: "spb-el spb-mid", onclick: (e) => e.stopPropagation() },
    h("div", { className: "spb-row" }, shuffle, plain("Previous", "back", () => Player.back()), play, plain("Next", "next", () => Player.next()), repeat), times);
  let clicked = 0, liked = null, playing = null;
  const label = (el, t) => { if (el.title !== t) el.title = el.ariaLabel = t; }; // writing the same value again would still make the browser recheck styles
  const put = (el, parent, before) => { if (parent && el.parentNode !== parent) parent.insertBefore(el, before || null); };
  // How wide the middle can be next to these buttons. Too little, and Spicetube folds the extension buttons into one.
  function space(bar, buttons, others) {
    const fresh = bar.localName === "ytmusic-miniplayer", most = fresh ? Math.min(bar.clientWidth * 0.34, 620) : Math.min(bar.clientWidth * 0.38, 720);
    return { most, least: Math.min(most, 300), room: bar.clientWidth - 24 - (fresh ? 100 : 0) - 2 * (buttons + others + 32) }; // the middle stays centred
  }
  Spicetube._fold = (buttons, others) => {
    const bar = $("ytmusic-miniplayer") || $("ytmusic-app-layout>ytmusic-player-bar"), { room, least } = space(bar, buttons, others);
    return room < least || innerWidth < 700;
  };
  function update() {
    if (document.hidden) return; // caught up as soon as the window is visible again
    drawStage();
    root.classList.toggle("spicetube-paused", !Player.isPlaying()); // stops the Rotating Cover Art record
    const fresh = $("ytmusic-miniplayer"), bar = fresh || $("ytmusic-app-layout>ytmusic-player-bar");
    if (!bar) return;
    const left = $(fresh ? ".ytMusicMiniPlayerLeftSection" : ".middle-controls", bar), right = $(fresh ? ".ytMusicMiniPlayerRightSection" : ".right-controls-buttons", bar);
    if (!left || !right) return; // the compact bar in very narrow windows
    // Measured before anything below changes the bar, because measuring right after a change makes the browser lay out the page an extra time
    const strip = $(".spicetube-playbar", right), wide = (list) => list.reduce((n, c) => n + (c.offsetWidth ? c.offsetWidth + 4 : 0), 0);
    const buttons = strip ? wide([...strip.children]) : 0, others = wide([...right.children].filter((c) => c !== strip && !c.matches(".spicetube-tools")));
    const { most, least, room } = space(bar, buttons, others), fold = root.classList.contains("spicetube-fold");
    const width = `${Math.round(document.fullscreenElement ? Math.min(bar.clientWidth * 0.6, 900) : fold ? most : Math.max(least, Math.min(most, room)))}px`;
    put(like, left, $(fresh ? ".ytMusicMiniPlayerTrackInfo" : ".content-info-wrapper", bar)?.nextSibling);
    if (fresh) { put(now, bar); put(total, bar); } else {
      put(mid, bar);
      if (seek.parentNode !== times || now.parentNode !== times) times.replaceChildren(now, seek, total);
      const on = Player.isPlaying(), rep = Player.getRepeat();
      if (on !== playing) { playing = on; play.replaceChildren(icon(on ? "pause" : "play", 20)); play.title = play.ariaLabel = on ? "Pause" : "Play"; }
      repeat.classList.toggle("active", rep > 0); repeat.classList.toggle("spb-one", rep === 2);
      label(repeat, ["Repeat off", "Repeat all", "Repeat one"][rep]);
      shuffle.classList.toggle("active", Player.getShuffle());
      const length = String(Math.max(1, Player.getDuration()));
      if (seek.max !== length) seek.max = length;
      if (!seek.matches(":active")) { seek.value = Player.getProgress(); fill(); }
    }
    for (const el of [queue, volbox, full]) put(el, right);
    if (bar.style.getPropertyValue("--spb-w") !== width) bar.style.setProperty("--spb-w", width);
    if (fresh) text(now, Player.formatTime(Player.getProgress()));
    text(total, Player.formatTime(Player.getDuration()));
    const on = Player.getHeart();
    if (on !== liked) {
      // Clicking like is worth a small bounce. Not when a liked song starts, and not when a like is taken away.
      if (on && Date.now() - clicked < 1500) { like.classList.add("spicetube-pop"); setTimeout(() => like.classList.remove("spicetube-pop"), 300); }
      liked = on; like.replaceChildren(svg(on ? LIKED : HEART)); like.classList.toggle("active", on); like.title = like.ariaLabel = on ? "Remove like" : "Like"; }
    const open = $("ytmusic-app-layout")?.hasAttribute("player-page-open") && !document.fullscreenElement;
    queue.classList.toggle("spb-open", !!open); label(queue, open ? "Close now playing" : "Open now playing");
    if (!vol.matches(":active")) { const v = Player.getMute() ? 0 : Math.round(Player.getVolume() * 100); vol.value = v; paint(v); }
  }
  document.head.append(style);
  root.classList.add("spb");
  document.addEventListener("fullscreenchange", onFull);
  addEventListener("mousemove", awake, { passive: true });
  const timer = setInterval(update, 250);
  let queued = 0;
  const onResize = () => { queued ||= requestAnimationFrame(() => { queued = 0; update(); }); }; // follow the window right away instead of on the next tick
  addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", update);
  update(); update(); // the second one measures with everything in place
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/spotifyBar.js") return;
    e.preventDefault(); // cleaned up here, so no reload is needed
    removeEventListener("spicetube:disable", off);
    document.removeEventListener("fullscreenchange", onFull);
    removeEventListener("mousemove", awake); clearTimeout(idle);
    delete Spicetube._fold; clearInterval(timer); removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", update); cancelAnimationFrame(queued);
    root.classList.remove("spicetube-paused", "spb-fs", "spb-idle", "spb");
    for (const b of document.querySelectorAll("ytmusic-miniplayer, ytmusic-player-bar")) b.style.removeProperty("--spb-w");
    for (const el of [style, stage, like, mid, now, total, queue, volbox, full]) el.remove();
  });
})();
