// NAME: Auto Skip Video
// AUTHOR: Spicetube
// DESCRIPTION: Skips music videos and user uploads so only official audio tracks play.
(() => {
  const { Player, showNotification } = Spicetube, LIMIT = 10;
  let inARow = 0;
  Player.addEventListener("songchange", (e) => {
    if (!(e.data.item.metadata["media.type"] === "video")) { inARow = 0; return; }
    if (++inARow > LIMIT) { // otherwise a queue with nothing else in it would skip forever
      inARow = 0;
      Player.pause();
      return showNotification(`Paused: the last ${LIMIT} songs were all skipped`, true);
    }
    showNotification(`Skipped video: ${e.data.item.name}`);
    Player.next();
  });
})();
