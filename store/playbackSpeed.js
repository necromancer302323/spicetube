// NAME: Playback Speed
// AUTHOR: Spicetube
// DESCRIPTION: Change song speed from 0.5x to 2x. Click to go faster, right-click to go slower. Kept between songs.
(() => {
  const { Player, LocalStorage } = Spicetube, steps = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  let speed = Number(LocalStorage.get("speed")) || 1;
  const step = (d) => { speed = steps[(steps.indexOf(speed) + d + steps.length) % steps.length] ?? 1; LocalStorage.set("speed", speed); apply(); };
  const btn = new Spicetube.Playbar.Button("Playback speed", "speed", () => step(1));
  btn.element.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); step(-1); };
  function apply() { Player.setSpeed(speed); btn.element.textContent = `${speed}x`; btn.active = speed !== 1; }
  Player.addEventListener("songchange", apply);
  apply();
})();
