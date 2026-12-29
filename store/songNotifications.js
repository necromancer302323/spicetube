// NAME: Song Notifications
// AUTHOR: Spicetube
// DESCRIPTION: Shows a desktop notification with the artwork when a new song starts while you're in another app.
(() => {
  const { Player } = Spicetube;
  let shown = null;
  const ask = () => { if (Notification.permission === "default") Notification.requestPermission(); };
  ask();
  addEventListener("click", ask, { once: true, capture: true });
  Player.addEventListener("songchange", (e) => {
    if (Notification.permission !== "granted" || document.hasFocus()) return;
    const t = e.data.item;
    shown?.close();
    shown = new Notification(t.name, { body: t.metadata.artist_name, icon: t.metadata.image_url, silent: true });
    shown.onclick = () => { window.focus(); shown.close(); };
  });
})();
