// NAME: Shuffle+
// AUTHOR: Spicetube
// DESCRIPTION: True random shuffle of everything up next, with no weighting. Its button is in the player bar and above the Up Next list.
(() => {
  const { Queue, h, icon, $ } = Spicetube, LABEL = "Shuffle+ up next";
  // YouTube Music's shuffle with a plus, because its own button is right next to this one
  const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="${Spicetube.SVGIcons.shuffle}M3.300 9.300h1.500v1.900h1.900v1.500H4.800v1.900H3.300v-1.900H1.400v-1.500h1.900z"/></svg>`;
  const mix = () => {
    const first = Queue.index + 1, last = Queue.items.length - 1;
    if (last <= first) return Spicetube.showNotification("Nothing up next to shuffle", true);
    for (let i = last; i > first; i--) { // Fisher-Yates; a swap is one or two moves
      const j = first + Math.floor(Math.random() * (i - first + 1));
      if (j === i) continue;
      Queue.move(j, i);
      if (i - 1 !== j) Queue.move(i - 1, j);
    }
    Spicetube.showNotification(`Shuffled ${last - first + 1} songs`);
  };
  new Spicetube.Playbar.Button(LABEL, ICON, mix);
  const inList = h("button", { type: "button", className: "spicetube-btn", title: LABEL, ariaLabel: LABEL, style: { marginRight: "8px" }, onclick: mix }, icon(ICON));
  setInterval(() => { const row = !document.hidden && $("ytmusic-queue-header-renderer #buttons"); if (row && inList.parentNode !== row) row.prepend(inList); }, 500); // next to Save
})();
