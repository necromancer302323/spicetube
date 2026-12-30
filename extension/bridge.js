// Isolated world. Applies theme CSS before first paint and relays page <-> service worker messages.
(() => {
  const style = document.createElement("style");
  style.id = "spicetube-user-css";
  // In Safari the page can still be completely empty here
  const mount = () => document.documentElement && !document.documentElement.append(style);
  if (!mount()) new MutationObserver((_, watch) => { if (mount()) watch.disconnect(); }).observe(document, { childList: true });

  chrome.storage.local.get("css").then(({ css }) => { style.textContent = css || ""; });
  let mine = "", last = ""; // this tab's account, and the one the stored css is for
  chrome.storage.onChanged.addListener((c) => {
    if (c.account) last = c.account.newValue;
    if (c.css && (!mine || !last || mine === last)) style.textContent = c.css.newValue || ""; // not when another tab uses another account
  });

  addEventListener("message", async (e) => {
    if (e.source !== window || e.data?.spicetube !== "req") return;
    const { id, op, args, account } = e.data;
    mine = account;
    let res;
    try {
      res = await chrome.runtime.sendMessage({ op, args, account });
    } catch {
      res = { error: `Spicetube was reloaded or updated. Press ${/Mac/.test(navigator.platform) ? "Cmd" : "Ctrl"}+R to reconnect.` };
    }
    postMessage({ spicetube: "res", id, res }, location.origin);
  });
})();
