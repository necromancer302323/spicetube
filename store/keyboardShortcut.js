// NAME: Keyboard Shortcuts
// AUTHOR: Spicetube
// DESCRIPTION: Vim-style keys. j/k scroll, gg/G top and bottom, Shift+H/L back and forward, m like, / search, Ctrl+arrows for tracks and volume. Press ? for the list.
(() => {
  const { Player, Platform, Mousetrap, h } = Spicetube;
  const scroller = () => {
    const visible = (e) => e && e.scrollHeight > e.clientHeight + 10 && e.offsetParent !== null;
    const queue = document.querySelector("#side-panel #tab-renderer, #side-panel ytmusic-tab-renderer");
    return document.querySelector(".spicetube-app") || (location.pathname === "/watch" && visible(queue) ? queue : document.scrollingElement);
  };
  const by = (y) => scroller().scrollBy({ top: y, behavior: "auto" });
  const binds = [
    ["j", "Scroll down", () => by(80)], ["k", "Scroll up", () => by(-80)],
    ["g g", "Top of page", () => scroller().scrollTo(0, 0)], ["shift+g", "Bottom of page", () => scroller().scrollTo(0, 1e7)],
    ["shift+h", "Go back", () => Platform.History.goBack()], ["shift+l", "Go forward", () => Platform.History.goForward()],
    ["m", "Like or unlike", () => Player.toggleHeart()], ["/", "Search", () => Platform.History.push("/search")],
    ["ctrl+left", "Previous track", () => Player.back()], ["ctrl+right", "Next track", () => Player.next()],
    ["ctrl+up", "Volume up", () => Player.increaseVolume()], ["ctrl+down", "Volume down", () => Player.decreaseVolume()],
    ["?", "Show this list", () => Spicetube.PopupModal.display({ title: "Keyboard shortcuts", content: h("div", {}, binds.map(([k, d]) =>
      h("div", { style: { display: "flex", justifyContent: "space-between", padding: "6px 0" } }, d, h("code", {}, k)))) })],
  ];
  for (const [k, , fn] of binds) Mousetrap.bind(k, fn);
})();
