// NAME: Loopy Loop
// AUTHOR: Spicetube
// DESCRIPTION: Loop part of a song. Click once to mark the start, again to mark the end, and a third time to clear. Saved per song.
(() => {
  const { Player, LocalStorage, showNotification } = Spicetube;
  let a = null, b = null;
  const key = () => `loop:${Player.data?.item.id}`;
  const btn = new Spicetube.Playbar.Button("Loop a section: mark start", "", () => {
    const now = Player.getProgress();
    if (a === null) { a = now; showNotification(`Loop starts at ${Player.formatTime(a)}`); }
    else if (b === null) {
      if (now - a < 1000) return showNotification("The end must be at least 1 second after the start", true);
      b = now; LocalStorage.set(key(), JSON.stringify([a, b]));
      showNotification(`Looping ${Player.formatTime(a)} to ${Player.formatTime(b)}`);
    } else { a = b = null; LocalStorage.remove(key()); showNotification("Loop cleared"); }
    update();
  });
  btn.element.textContent = "A-B";
  function update() {
    btn.active = a !== null;
    btn.label = a === null ? "Loop a section: mark start" : b === null ? "Loop a section: mark end" : `Clear loop ${Player.formatTime(a)}–${Player.formatTime(b)}`;
  }
  const load = () => { [a, b] = JSON.parse(LocalStorage.get(key()) || "[null,null]"); update(); };
  Player.addEventListener("songchange", load);
  // Only jump when playback runs past the end, so seeking further ahead still works
  Player.addEventListener("onprogress", (e) => { if (b !== null && e.data >= b && e.data < b + 1500) Player.seek(a); });
  if (Player.data) load();
})();
