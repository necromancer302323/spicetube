// Asks the running Spicetube window what works. Used by .github/workflows/windows.yml, which starts it with a debugging port.
const [port, wanted] = process.argv.slice(2), sleep = (n) => new Promise((r) => setTimeout(r, n));
let page;
for (let i = 0; i < 40 && !page; i++) { await sleep(1000); page = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])).find((t) => t.type === "page" && t.url.startsWith("https://music.youtube.com")); }
if (!page) throw Error("No YouTube Music window");
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
const run = (expression) => new Promise((r) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) r(d.result.result?.value ?? JSON.stringify(d.result)); }; ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
await sleep(8000);
const out = JSON.parse(await run(`(async () => { const s = await Spicetube._call("state"), was = s.items.filter((i) => i.enabled).length;
  for (const i of s.items) if (i.type === "extension") await Spicetube._call("toggle", { id: i.id, on: true });
  const hello = await Spicetube._call("connect", { path: "nearby", query: { first: 1 } });
  const l = Object.entries(Spicetube._loaded); return JSON.stringify({ title: document.title, version: s.version, items: s.items.length, was, ran: l.filter((x) => !x[1]).length, bad: l.filter((x) => x[1]), hello, menu: (document.querySelector(".spicetube-flame").click(), [...document.querySelectorAll(".spicetube-menu button")]).map((e) => e.textContent) }); })()`));
console.log(out);
if (out.items < 30 || out.bad.length || !out.menu.includes("Spotify Import") || !out.hello.name || out.ran < +wanted) { console.error("FAILED"); process.exit(1); }
process.exit(0);
