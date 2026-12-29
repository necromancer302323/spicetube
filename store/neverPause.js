// NAME: Never Pause
// AUTHOR: Spicetube
// DESCRIPTION: Keeps the music going. Answers the “Are you still listening?” prompt, and starts the next song if YouTube Music gets stuck after one ends.
(() => {
  const { Player, Queue, Platform } = Spicetube;
  const keepAlive = () => {
    window._lact = Date.now(); // YouTube's own "last activity" clock
    const prompt = document.querySelector("ytmusic-you-there-renderer");
    if (prompt?.offsetParent) prompt.querySelector("button")?.click();
  };
  setInterval(keepAlive, 30e3);
  keepAlive();

  // YouTube Music normally moves on within a second. State 0 means "ended"; paused songs have another state, so the sleep timer still works.
  let since = 0, tries = 0, id = null;
  setInterval(() => {
    const now = Player.data?.item, ended = Player.origin?.getPlayerState() === 0 && now?.metadata.is_advertisement !== "true";
    if (!ended || now.id !== id) { since = ended ? Date.now() : 0; tries = 0; id = now?.id; return; }
    if (Date.now() - since < 3000 || tries >= 2) return;
    since = Date.now(); tries++;
    if (Player.getRepeat() === 2) { Player.seek(0); Player.play(); return; }
    const next = Queue.nextTracks.find(Boolean);
    if (!next) return; // the end of the queue
    if (tries === 1) Player.next(); else Platform.History.push(`/watch?v=${next.id}&list=RDAMVM${next.id}`); // the next button is stuck too, so open the song itself
  }, 1000);
})();
