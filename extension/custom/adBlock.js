// NAME: Ad Blocker
// AUTHOR: Spicetube
// DESCRIPTION: No ads between songs, and no “Get Premium” pop-ups. Reload YouTube Music after turning it on or off.
// Registered by sw.js to run before the page's own scripts, so ads are gone from the song data before the player reads it.
(() => {
  if (window.__spicetubeAds) return; // already running since the page started
  window.__spicetubeAds = true;
  const KEYS = ["adPlacements", "adSlots", "playerAds", "adBreakHeartbeatParams"];
  const clean = (o) => {
    if (o && typeof o === "object") for (const r of [o, o.playerResponse]) if (r && typeof r === "object") for (const k of KEYS) if (k in r) delete r[k];
    return o;
  };
  // Every way the page turns an answer from YouTube into an object
  const parse = JSON.parse, json = Response.prototype.json;
  JSON.parse = function (...a) { return clean(parse.apply(this, a)); };
  Response.prototype.json = function () { return json.call(this).then(clean); };

  // An ad that got through anyway (it was already loading, or YouTube changed something): silent, and over in a second or two
  const player = (v) => v.closest?.("#movie_player");
  let silenced = null;
  const skip = (e) => {
    const v = e.target, p = v instanceof HTMLVideoElement && player(v);
    if (!p) return;
    if (p.classList.contains("ad-showing")) {
      if (!v.muted) { v.muted = true; silenced = v; }
      if (v.duration > 1 && isFinite(v.duration) && v.currentTime < v.duration - 1) v.currentTime = v.duration - 0.5; // going to the very end can leave it hanging for 10 seconds
      if (v.playbackRate !== 16) v.playbackRate = 16; // the player resets this for the song
      p.querySelector(".ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button")?.click();
    } else if (silenced) { silenced.muted = !!p.isMuted?.(); silenced = null; }
  };
  for (const type of ["loadedmetadata", "playing", "timeupdate"]) document.addEventListener(type, skip, true);

  const css = new CSSStyleSheet();
  css.replaceSync("ytmusic-mealbar-promo-renderer,ytmusic-statement-banner-renderer,ytmusic-companion-ad-renderer,ytmusic-player-legacy-desktop-watch-ads-renderer,#player-ads,.ytp-ad-module{display:none!important}");
  document.adoptedStyleSheets.push(css);
})();
