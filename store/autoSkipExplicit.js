// NAME: Auto Skip Explicit
// AUTHOR: Spicetube
// DESCRIPTION: Skips songs that YouTube Music marks as explicit.
(() => {
  const { Player, showNotification } = Spicetube, LIMIT = 10;
  let inARow = 0;
  Player.addEventListener("songchange", (e) => {
    if (!(e.data.item.metadata.is_explicit === "true")) { inARow = 0; return; }
    if (++inARow > LIMIT) { // otherwise a queue with nothing else in it would skip forever
      inARow = 0;
      Player.pause();
      return showNotification(`Paused: the last ${LIMIT} songs were all skipped`, true);
    }
    showNotification(`Skipped explicit: ${e.data.item.name}`);
    Player.next();
  });
})();
