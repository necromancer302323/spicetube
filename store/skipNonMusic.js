// NAME: Skip Non-Music Parts
// AUTHOR: Spicetube
// DESCRIPTION: Jumps over talking, long intros and sponsor reads in music videos, using SponsorBlock data. Only a partial, anonymous song hash is sent.
(() => {
  const { Player, showNotification, Settings } = Spicetube;
  const cfg = Settings.register("bundled/skipNonMusic.js", { title: "Skip Non-Music Parts", onChange: () => load(), fields: [
    { key: "music_offtopic", label: "Skip talking, intros and other non-music", type: "toggle", value: true },
    { key: "sponsor", label: "Skip sponsor messages", type: "toggle", value: true },
    { key: "selfpromo", label: "Skip self-promotion", type: "toggle", value: true },
    { key: "interaction", label: "Skip “like and subscribe” reminders", type: "toggle", value: true },
    { key: "tell", label: "Show a message when something is skipped", type: "toggle", value: true },
  ] });
  const CATEGORIES = () => ["music_offtopic", "sponsor", "selfpromo", "interaction"].filter((c) => cfg[c]);
  let segments = [], songId = null, undoUntil = 0;
  async function load() {
    const id = Player.data?.item.id;
    if (!id) return;
    songId = id; segments = [];
    if (!CATEGORIES().length) return;
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const r = await fetch(`https://sponsor.ajay.app/api/skipSegments/${hash.slice(0, 4)}?categories=${encodeURIComponent(JSON.stringify(CATEGORIES()))}`).catch(() => null);
    if (!r?.ok) return; // 404 means nothing is known; the song just plays normally
    const found = (await r.json()).find((v) => v.videoID === id)?.segments || [];
    if (songId === id) segments = found.filter((s) => s.actionType === "skip").map((s) => ({ from: s.segment[0] * 1000, to: s.segment[1] * 1000, done: false }));
  }
  Player.addEventListener("songchange", load);
  Player.addEventListener("onprogress", (e) => {
    if (Player.data.item.id !== songId || Date.now() < undoUntil) return;
    // Each part is skipped once, so seeking back into it lets you hear it
    const s = segments.find((x) => !x.done && e.data >= x.from && e.data < x.to - 500);
    if (!s) return;
    s.done = true;
    if (s.to >= Player.getDuration() - 1500) Player.next(); else Player.seek(s.to);
    if (cfg.tell) showNotification(`Skipped ${Math.round((s.to - s.from) / 1000)}s of non-music`);
    undoUntil = Date.now() + 500;
  });
  load();
})();
