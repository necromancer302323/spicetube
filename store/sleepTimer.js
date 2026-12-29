// NAME: Sleep Timer
// AUTHOR: Spicetube
// DESCRIPTION: Pause the music after a set time or when the current song ends. Fades out over the last 10 seconds.
(() => {
  const { h, Player, PopupModal, showNotification } = Spicetube;
  let endAt = 0, atSongEnd = false, volume = null, chosen = "";
  const btn = new Spicetube.Playbar.Button("Sleep timer", "timer", () => PopupModal.display({ title: btn.label, content: h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px" } },
    [5, 15, 30, 45, 60, 90].map((m) => pick(`${m} min`, () => { endAt = Date.now() + m * 60e3; showNotification(`Music will pause in ${m} minutes`); })),
    pick("End of song", () => { atSongEnd = true; showNotification("Music will pause after this song"); }),
    (endAt || atSongEnd) && pick("Turn off", () => { chosen = ""; showNotification("Sleep timer off"); })) }));
  const pick = (label, fn) => {
    const on = label === chosen, fill = on ? { background: "var(--spice-button,#fff)", color: "var(--spice-main,#000)", borderColor: "transparent" } : {};
    return h("button", { className: "spicetube-btn", ariaPressed: String(on), style: { border: "1px solid currentColor", padding: "0 14px", ...fill }, onclick: () => { reset(); chosen = label; fn(); update(); PopupModal.hide(); } }, label);
  };
  function reset() { chosen = ""; endAt = 0; atSongEnd = false; if (volume !== null) Player.setVolume(volume); volume = null; }
  function update() { btn.active = !!endAt || atSongEnd; btn.label = endAt ? `Sleep timer: ${Math.ceil((endAt - Date.now()) / 60e3)} min left` : atSongEnd ? "Sleep timer: end of song" : "Sleep timer"; }
  function stop() { Player.pause(); reset(); update(); showNotification("Sleep timer paused the music"); }
  Player.addEventListener("songchange", () => { if (atSongEnd) stop(); });
  setInterval(() => {
    if (!endAt) return;
    const left = endAt - Date.now();
    if (left <= 0) return stop();
    if (left < 10e3 && Player.isPlaying()) { volume ??= Player.getVolume(); Player.setVolume(volume * left / 10e3); }
    update();
  }, 500);
})();
