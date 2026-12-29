// NAME: Shuffle+
// AUTHOR: Spicetube
// DESCRIPTION: True random shuffle of everything up next, with no weighting. Adds a button to the player bar.
(() => {
  new Spicetube.Playbar.Button("Shuffle+ up next", "shuffle", () => {
    const { Queue } = Spicetube, first = Queue.index + 1, last = Queue.items.length - 1;
    if (last <= first) return Spicetube.showNotification("Nothing up next to shuffle", true);
    for (let i = last; i > first; i--) { // Fisher-Yates; a swap is one or two moves
      const j = first + Math.floor(Math.random() * (i - first + 1));
      if (j === i) continue;
      Queue.move(j, i);
      if (i - 1 !== j) Queue.move(i - 1, j);
    }
    Spicetube.showNotification(`Shuffled ${last - first + 1} songs`);
  });
})();
