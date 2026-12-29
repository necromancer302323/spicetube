// NAME: Dynamic Colors
// AUTHOR: Spicetube
// DESCRIPTION: Recolors YouTube Music to match the current album art. Works with or without a theme.
(() => {
  const { h, Player, Settings } = Spicetube, root = document.documentElement;
  const style = h("style", {}, `
  html.spicetube-dynamic :is(body,ytmusic-app,ytmusic-app-layout,ytmusic-browse-response,ytmusic-search-page,ytmusic-player-page,#nav-bar-background,ytmusic-nav-bar),html.spicetube-dynamic body{background:var(--spice-main)!important}
  html.spicetube-dynamic ytmusic-app-layout>:is([slot="nav-bar"],[slot="player-bar"]){width:100%!important}
  html.spicetube-dynamic :is(#mini-guide-background,#guide-wrapper,#guide-content,ytmusic-guide-renderer){background:var(--spice-sidebar)!important}
  html.spicetube-dynamic :is(#player-bar-background,ytmusic-player-bar,ytmusic-miniplayer){background:var(--spice-player)!important;transition:background .8s}
  html.spicetube-dynamic .ytmusicPlayerControlsPlayPauseButton button{background:var(--spice-button)!important;color:var(--spice-on-button)!important}
  html.spicetube-dynamic,html.spicetube-dynamic ytmusic-app{--yt-sys-color-baseline--static-brand-red:var(--spice-button)!important;--yt-sys-color-baseline--static-magenta:var(--spice-button)!important;--ytmusic-playback-progress-color:var(--spice-button)!important}`);
  document.head.append(style);
  const hsl = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [hue * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
  };
  const rgb = (hue, s, l) => { const f = (n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
  const pixels = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 40;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, 40, 40);
      try { resolve(x.getImageData(0, 0, 40, 40).data); } catch (e) { reject(e); }
    };
    img.onerror = reject; img.src = url;
  });
  let current = null, applied = [];
  const cfg = Settings.register("bundled/dynamicColors.js", { title: "Dynamic Colors", onChange: () => { current = null; update(); }, fields: [
    { key: "vivid", label: "Color strength", type: "range", min: 0, max: 200, step: 10, value: 100, unit: "%" },
    { key: "light", label: "Background brightness", type: "range", min: 0, max: 200, step: 10, value: 100, unit: "%" },
  ] });
  async function update() {
    const t = Player.data?.item;
    if (!t || current === t.id) return;
    current = t.id;
    let data;
    try { data = await pixels(t.metadata.image_url || `https://i.ytimg.com/vi/${t.id}/mqdefault.jpg`); } catch { return; } // keep the previous colors
    if (current !== t.id) return;
    // Vote for a hue, weighted towards vivid, mid-bright pixels
    const buckets = Array.from({ length: 24 }, () => ({ w: 0, s: 0 }));
    for (let i = 0; i < data.length; i += 4) {
      const [hue, s, l] = hsl([data[i], data[i + 1], data[i + 2]]), w = s * (1 - Math.abs(2 * l - 1)), b = buckets[Math.floor(hue / 15) % 24];
      b.w += w; b.s += s * w;
    }
    const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
    const hue = buckets.indexOf(best) * 15 + 7.5, grey = best.w < 15, sat = grey ? 0 : best.s / best.w;
    // Fixed lightness keeps white text readable whatever the artwork is
    const shade = (s, l) => rgb(hue, Math.min(1, sat * s * cfg.vivid / 100), l * cfg.light / 100);
    const colors = { main: shade(0.45, 0.09), sidebar: shade(0.45, 0.07), player: shade(0.5, 0.15), card: shade(0.4, 0.2), "tab-active": shade(0.4, 0.24), notification: shade(0.4, 0.26), button: rgb(hue, grey ? 0 : Math.max(0.55, sat), 0.68), text: [255, 255, 255], subtext: [190, 190, 190] };
    colors["on-text"] = colors["on-button"] = colors.main;
    for (const [k, c] of Object.entries(colors)) {
      root.style.setProperty(`--spice-${k}`, `rgb(${c})`, "important");
      root.style.setProperty(`--spice-rgb-${k}`, c.join(), "important");
    }
    applied = Object.keys(colors);
    root.classList.add("spicetube-dynamic");
  }
  Player.addEventListener("songchange", update);
  addEventListener("spicetube:disable", function off(e) {
    if (e.detail !== "bundled/dynamicColors.js") return;
    e.preventDefault(); // handled here, so no reload is needed
    removeEventListener("spicetube:disable", off);
    Player.removeEventListener("songchange", update);
    current = null; // drops any artwork still loading
    style.remove(); root.classList.remove("spicetube-dynamic");
    for (const k of applied) { root.style.removeProperty(`--spice-${k}`); root.style.removeProperty(`--spice-rgb-${k}`); }
  });
  update();
})();
