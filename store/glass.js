// NAME: Glass
// AUTHOR: Spicetube
// DESCRIPTION: A see-through look with the blurred album cover behind the whole app. Works on top of any theme, which sets the tint.
(() => {
  const { h, Player, Settings } = Spicetube, root = document.documentElement;
  // The cover is blurred once into a small picture, shown by a single image behind everything. The rest of the app is see-through or lightly tinted.
  // The tint is a shadow because Chrome can fade between two pictures, but not when a gradient is mixed in.
  // Only the thin bars that content scrolls under paint their own strip of it, because repainting big areas made resizing the window slow.
  const G = "html.spicetube-glass:root", pic = (tint) => `background:var(--spicetube-glass) center/100vw 100vh no-repeat fixed!important;box-shadow:inset 0 0 0 100vmax rgba(var(--spice-rgb-main),${tint})!important`;
  const style = h("style", {}, `
  .spicetube-glass-bg{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:var(--spice-main)}.spicetube-glass-bg{transition:background-color .7s}.spicetube-glass-bg div{width:100%;height:100%;opacity:.55;will-change:transform}
  .spicetube-glass-bg img{position:absolute;inset:0;width:100%;height:100%}.spicetube-glass-bg img+img{animation:spicetube-in .7s ease-in-out} /* the next cover fades in over the last one */
  ${G}:not(.spicetube-lite) :is(#x,ytmusic-nav-bar,ytmusic-tabs.stuck,ytmusic-player-bar,ytmusic-miniplayer,#guide-wrapper){transition:background .7s ease-in-out,box-shadow .7s ease-in-out}
  html.spicetube-lite .spicetube-glass-bg img{animation:none}@media(prefers-reduced-motion:reduce){.spicetube-glass-bg img+img{animation:none}${G} :is(#x,ytmusic-nav-bar,ytmusic-tabs.stuck,ytmusic-player-bar,ytmusic-miniplayer){transition:none}}html.spb-fs .spicetube-glass-bg{display:none}
  ${G} :is(#x,body,ytmusic-app,ytmusic-app-layout,#content,#content-wrapper,ytmusic-browse-response,ytmusic-search-page,ytmusic-section-list-renderer,ytmusic-tabbed-search-results-renderer,.background-gradient),${G} body:not(#x){background:transparent!important}
  ${G} ytmusic-browse-response :is(#x,#background,.background,ytmusic-background-overlay-renderer){opacity:0!important} /* its own colored glow, which ends in a hard edge */
  ${G} :is(#x,ytmusic-nav-bar,ytmusic-tabs.stuck){${pic(0.5)}}
  ${G} :is(#x,#nav-bar-background,ytmusic-player-page,#player-page,.spicetube-app){background:transparent!important}
  /* These pages are see-through, so hide what they cover. When the now playing page closes, wait until it has slid away. */
  ${G} ytmusic-app-layout>#content{transition:visibility 0s .25s}
  ${G} ytmusic-app-layout[player-visible][player-page-open]>#content,${G} body:has(>.spicetube-app) ytmusic-app-layout>:is(#content,ytmusic-player-page){visibility:hidden!important;transition:none!important}
  ${G} body:has(>.spicetube-app) ytmusic-player-page *{visibility:hidden!important}
  ${G} :is(#x,#guide-wrapper,#mini-guide-background){background:rgba(var(--spice-rgb-main),.31)!important}
  ${G} :is(#x,tp-yt-app-drawer:not([persistent])) #guide-wrapper{${pic(0.62)}} /* in narrow windows it opens on top of the page */
  ${G} :is(#x,#guide-content,ytmusic-guide-renderer,tp-yt-app-drawer #contentContainer,#guide-spacer){background:transparent!important}
  ${G}:not(.spb-fs) :is(#x,ytmusic-player-bar,ytmusic-miniplayer){${pic(0.66)}}${G} #player-bar-background:not(#x){background:transparent!important}
  ${G} :is(#x,#nav-bar-divider,#guide-divider){border-color:rgba(var(--spice-rgb-text),.08)!important}
  ${G} :is(#x,ytmusic-player-queue-item[selected],ytmusic-guide-entry-renderer[active] tp-yt-paper-item,ytmusic-search-box .search-box){background:rgba(var(--spice-rgb-text),.12)!important}
  ${G} .spicetube-app :is(.sm-card){background:rgba(var(--spice-rgb-text),.07)}`);
  const covers = h("div"), bg = h("div", { className: "spicetube-glass-bg", ariaHidden: "true" }, covers);
  const load = (url) => new Promise((resolve, reject) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
  let current = null, picture = null, later = 0;
  const show = () => { covers.style.opacity = cfg.show / 100; };
  const cfg = Settings.register("bundled/glass.js", { title: "Glass", onChange: () => { show(); clearTimeout(later); later = setTimeout(() => { current = null; update(); }, 250); }, fields: [
    { key: "show", label: "Cover strength", type: "range", min: 10, max: 100, step: 5, value: 55, unit: "%" },
    { key: "blur", label: "Blur", type: "range", min: 4, max: 60, step: 2, value: 32 },
    { key: "color", label: "Color", type: "range", min: 0, max: 250, step: 10, value: 140, unit: "%" },
  ] });
  show();
  async function update() {
    const t = Player.data?.item;
    if (!t || current === t.id || t.metadata.is_advertisement === "true") return;
    current = t.id;
    let blob;
    for (const url of [t.metadata.image_url, `https://i.ytimg.com/vi/${t.id}/mqdefault.jpg`]) {
      if (!url) continue;
      try {
        const img = await load(url), c = h("canvas", { width: 480, height: 270 }), x = c.getContext("2d");
        const paint = (dim) => { x.filter = `blur(${cfg.blur}px) saturate(${cfg.color / 100}) brightness(${dim})`; x.drawImage(img, -90, -195, 660, 660); };
        paint(1);
        // Dim bright covers just enough that text on top stays readable
        const px = x.getImageData(0, 0, 480, 270).data;
        let top = 0;
        for (let i = 0; i < px.length; i += 160) top = Math.max(top, (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255);
        if (top > 0.34) paint(0.34 / top);
        blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
        break;
      } catch { /* try the next picture */ }
    }
    if (!blob || current !== t.id || !style.isConnected) return; // keep the previous picture
    const url = URL.createObjectURL(blob);
    const next = await load(url).catch(() => null); // decoded first, so the change doesn't flash
    if (!next || current !== t.id || !style.isConnected) return URL.revokeObjectURL(url); // skipped to another song meanwhile
    const last = [...covers.children], before = picture;
    next.alt = ""; covers.append(next);
    setTimeout(() => { for (const el of last) el.remove(); if (before) URL.revokeObjectURL(before); }, 900); // when the fade is over
    root.style.setProperty("--spicetube-glass", `url(${url})`);
    root.classList.add("spicetube-glass");
    picture = url;
  }
  document.head.append(style); document.body.prepend(bg);
  Player.addEventListener("songchange", update);
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/glass.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", off); Player.removeEventListener("songchange", update);
    style.remove(); bg.remove(); root.classList.remove("spicetube-glass"); root.style.removeProperty("--spicetube-glass");
    if (picture) URL.revokeObjectURL(picture);
  });
  update();
})();
