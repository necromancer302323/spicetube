// NAME: Audio Quality
// AUTHOR: Spicetube
// DESCRIPTION: Shows the sound quality you are really getting in the Spicetube (flame) menu, and tells you when a better one is available. YouTube Music has no lossless audio: 256 kbps is the most it offers, with Premium.
(() => {
  const { Player, Menu, showNotification } = Spicetube;
  const info = () => {
    const p = Player.origin, playing = +(p?.getStatsForNerds?.().codecs?.match(/\((\d+)[^)]*\)\s*$/)?.[1] || 0);
    const all = (p?.getPlayerResponse?.()?.streamingData?.adaptiveFormats || []).filter((f) => f.mimeType?.startsWith("audio/"));
    const kbps = (f) => Math.round((f.averageBitrate || f.bitrate) / 1000), now = all.find((f) => f.itag === playing);
    if (!now) return null;
    return { kbps: kbps(now), codec: /opus/.test(now.mimeType) ? "Opus" : "AAC", best: Math.max(...all.map(kbps)), high: now.audioQuality === "AUDIO_QUALITY_HIGH", hasHigh: all.some((f) => f.audioQuality === "AUDIO_QUALITY_HIGH") };
  };
  const label = () => { const i = info(); return i ? `Audio: ${i.kbps} kbps ${i.codec}` : "Audio quality"; };
  const item = new Menu.Item(label(), false, () => {
    const i = info();
    showNotification(!i ? "Play a song first" : i.high ? `${i.kbps} kbps ${i.codec}. This is the best YouTube Music has.`
      : i.hasHigh ? `${i.kbps} kbps ${i.codec}, but ${i.best} kbps is available. Set audio quality to the highest in YouTube Music's Settings.`
        : `${i.kbps} kbps ${i.codec}. This song has nothing better for your account. High quality needs Premium.`, false, 6000);
  });
  item.register();
  Object.defineProperty(item, "name", { get: label }); // looked up when the menu opens, because the player can switch quality in the middle of a song
})();
