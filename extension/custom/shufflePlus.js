// NAME: Shuffle+
// AUTHOR: Spicetube
// DESCRIPTION: True random shuffle of everything up next, with no weighting. Its button is in the player bar and above the Up Next list.
(() => {
  const { h, icon, $ } = Spicetube, LABEL = "Shuffle+ up next";
  // YouTube Music's shuffle with a plus, because its own button is right next to this one
  const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="${Spicetube.SVGIcons.shuffle}M3.300 9.300h1.500v1.900h1.900v1.500H4.800v1.900H3.300v-1.900H1.400v-1.500h1.900z"/></svg>`;
  const mix = () => {
    const inner = $("#queue")?.queue?.store, store = inner?.store || inner, { items = [], selectedItemIndex: at = -1, nextQueueItemId } = store?.getState().queue || {};
    const next = items.slice(at + 1);
    if (next.length < 2) return Spicetube.showNotification("Nothing up next to shuffle", true);
    for (let i = next.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [next[i], next[j]] = [next[j], next[i]]; } // Fisher-Yates
    store.dispatch({ type: "UPDATE_ITEMS", payload: { currentIndex: at, items: next, shouldAssignIds: false, nextQueueItemId } }); // all at once: the page redraws the list after every change
    Spicetube.showNotification(`Shuffled ${next.length} songs`);
  };
  new Spicetube.Playbar.Button(LABEL, ICON, mix);
  const inList = h("button", { type: "button", className: "spicetube-btn", title: LABEL, ariaLabel: LABEL, style: { marginRight: "8px" }, onclick: mix }, icon(ICON));
  setInterval(() => { const row = !document.hidden && $("ytmusic-queue-header-renderer #buttons"); if (row && inList.parentNode !== row) row.prepend(inList); }, 500); // next to Save
})();
