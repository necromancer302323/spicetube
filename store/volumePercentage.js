// NAME: Volume Percentage
// AUTHOR: Spicetube
// DESCRIPTION: Puts the volume slider next to the speaker and shows the exact volume above it while it moves. Scroll on the slider to change by 1%. Not needed with Spotify Player Bar, which has the same slider.
(() => {
  const { h, Player, $ } = Spicetube, root = document.documentElement;
  document.head.append(h("style", {}, `
  html.spv :is(ytmusic-app-layout>ytmusic-player-bar #volume-slider,.ytMusicMiniPlayerVolumePopup){display:none!important}
  html.spv ytmusic-player-bar .right-controls-buttons>.repeat{order:1}html.spv ytmusic-player-bar .right-controls-buttons>.shuffle{order:2}html.spv ytmusic-player-bar .right-controls-buttons>.volume{order:3}
  .spv-box{position:relative;display:flex;flex:none;align-items:center;height:48px;margin:0 12px 0 0;order:4}html:not(.spv) .spv-box{display:none}
  .ytMusicMiniPlayerRightSection>.spv-box{order:0}
  .spv-vol{appearance:none;width:92px;height:4px;margin:0;border-radius:2px;cursor:pointer;background:linear-gradient(to right,var(--fill,var(--spice-text,#fff)) var(--v,0%),rgba(var(--spice-rgb-text,255,255,255),.25) var(--v,0%))}
  .spv-vol:is(:hover,:focus-visible){--fill:var(--spice-button,#f03)}.spv-vol:focus-visible{outline:2px solid var(--spice-text,#fff);outline-offset:6px}
  .spv-vol::-webkit-slider-thumb{appearance:none;width:12px;height:12px;border-radius:50%;background:var(--spice-text,#fff);opacity:0}.spv-vol:is(:hover,:focus-visible)::-webkit-slider-thumb{opacity:1}
  .spv-pct{position:absolute;left:calc(6px + (100% - 12px)*var(--p,0)/100);bottom:calc(50% + 11px);transform:translateX(-50%);padding:3px 7px;border-radius:6px;background:var(--spice-card,#282828);box-shadow:0 2px 10px rgba(0,0,0,.5);font:500 12px/14px Roboto,sans-serif;font-variant-numeric:tabular-nums;color:var(--spice-text,#fff);white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .15s}
  .spv-pct.on{opacity:1}`));
  const pct = h("span", { className: "spv-pct", ariaHidden: "true" });
  const slider = h("input", { type: "range", min: 0, max: 100, className: "spv-vol", ariaLabel: "Volume", oninput: () => { Player.setVolume(slider.value / 100); if (slider.value === "0") Player.setMute(true); paint(+slider.value); flash(); } });
  const box = h("div", { className: "spv-box", onclick: (e) => e.stopPropagation() }, pct, slider); // clicks on the bar itself open the now playing page
  let hide = 0, shown = null;
  const flash = () => { pct.classList.add("on"); clearTimeout(hide); hide = setTimeout(() => slider.matches(":active") ? flash() : pct.classList.remove("on"), 900); };
  const paint = (v) => { if (v === shown) return; shown = v; slider.style.setProperty("--v", `${v}%`); pct.style.setProperty("--p", v); pct.textContent = `${v}%`; };
  const wheel = (e) => { e.preventDefault(); if (!e.deltaY) return; Player.setVolume(Player.getVolume() + (e.deltaY < 0 ? 0.01 : -0.01)); update(); flash(); };
  box.addEventListener("wheel", wheel, { passive: false });
  // In narrow windows YouTube Music hides its volume button, so a number joins the other extension buttons instead
  const btn = new Spicetube.Playbar.Button("Volume: scroll to change, click to mute", "", () => { Player.toggleMute(); update(); });
  btn.element.style.minWidth = "48px";
  btn.element.dataset.volumePercent = ""; // Spotify Player Bar hides this one when its slider is there
  btn.element.addEventListener("wheel", wheel, { passive: false });
  function update() {
    if (document.hidden) return;
    const fresh = $("ytmusic-miniplayer"), speaker = fresh ? $("ytmusic-miniplayer .ytMusicMiniPlayerVolumeWrapper") : $("ytmusic-app-layout>ytmusic-player-bar .right-controls-buttons .volume");
    const on = !root.classList.contains("spb") && !!speaker?.offsetWidth && (!fresh || innerWidth > 1100);
    root.classList.toggle("spv", on);
    if (on) { if (speaker.nextSibling !== box) speaker.after(box); if (btn.element.parentNode) btn.deregister(); }
    else if (!btn.element.parentNode) btn.register();
    const v = Player.getMute() ? 0 : Math.round(Player.getVolume() * 100), t = Player.getMute() ? "Muted" : `${v}%`;
    if (btn.element.textContent !== t) btn.element.textContent = t;
    if (!slider.matches(":active")) { slider.value = v; paint(v); }
  }
  setInterval(update, 300); update();
})();
