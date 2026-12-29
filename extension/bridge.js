// Isolated world. Applies theme CSS before first paint and relays page <-> service worker messages.
(() => {
  const style = document.createElement("style");
  style.id = "spicetube-user-css";
  const mount = () => document.documentElement?.append(style);
  document.documentElement ? mount() : addEventListener("readystatechange", mount, { once: true });

  chrome.storage.local.get("css").then(({ css }) => { style.textContent = css || ""; });
  chrome.storage.onChanged.addListener((c) => { if (c.css) style.textContent = c.css.newValue || ""; });

  addEventListener("message", async (e) => {
    if (e.source !== window || e.data?.spicetube !== "req") return;
    const { id, op, args } = e.data;
    let res;
    try {
      res = await chrome.runtime.sendMessage({ op, args });
    } catch {
      res = { error: `Spicetube was reloaded or updated. Press ${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+R to reconnect.` };
    }
    postMessage({ spicetube: "res", id, res }, location.origin);
  });
})();
