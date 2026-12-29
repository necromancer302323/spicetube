// NAME: Copy Song Link
// AUTHOR: Spicetube
// DESCRIPTION: Copies a clean link to any song, without tracking or playlist extras. Adds a player bar button and right-click options.
(() => {
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); Spicetube.showNotification(`Copied ${what}`); }
    catch { Spicetube.showNotification("Couldn't copy. Click the YouTube Music window and try again.", true); }
  };
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3.900 12A3.100 3.100 0 0 1 7 8.900h4V7H7a5 5 0 0 0 0 10h4v-1.900H7A3.100 3.100 0 0 1 3.900 12zM8 13h8v-2H8v2zm9-6h-4v1.900h4a3.100 3.100 0 0 1 0 6.200h-4V17h4a5 5 0 0 0 0-10z"/></svg>';
  const link = (t) => copy(`https://music.youtube.com/watch?v=${t.id}`, "song link");
  new Spicetube.Playbar.Button("Copy song link", ICON, () => Spicetube.Player.data && link(Spicetube.Player.data.item));
  new Spicetube.ContextMenu.Item("Copy clean link", (_, t) => link(t), undefined, ICON).register();
  new Spicetube.ContextMenu.Item("Copy title and artist", (_, t) => copy(`${t.name} – ${t.metadata.artist_name}`, "title and artist"), undefined, ICON).register();
})();
