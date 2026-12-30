// node install/firefox.test.mjs <violentmonkey.xpi> [firefox program]: installs site/spicetube.user.js in the real Violentmonkey in the real Firefox and uses it
// Needs: npm i --no-save selenium-webdriver, geckodriver on PATH, and node install/userscript.mjs first
import { Builder } from "selenium-webdriver"; import firefox from "selenium-webdriver/firefox.js";
import fs from "node:fs"; import http from "node:http"; import path from "node:path"; import assert from "node:assert";
const sleep = (n) => new Promise((r) => setTimeout(r, n)), script = fs.readFileSync(new URL("../site/spicetube.user.js", import.meta.url));
const server = http.createServer((_, r) => { r.writeHead(200, { "content-type": "application/javascript; charset=utf-8" }); r.end(script); }).listen(8766, "127.0.0.1");
const options = new firefox.Options().addArguments("-headless", "--width=1440", "--height=900").setPageLoadStrategy("none").setPreference("media.volume_scale", "0.0").setPreference("media.autoplay.default", 0).setPreference("media.autoplay.blocking_policy", 0);
if (process.argv[3]) options.setBinary(path.resolve(process.argv[3]));
const service = new firefox.ServiceBuilder(process.env.GECKOWEBDRIVER && path.join(process.env.GECKOWEBDRIVER, "geckodriver.exe")).addArguments("--allow-system-access");
const d = await new Builder().forBrowser("firefox").setFirefoxOptions(options).setFirefoxService(service).build();
const run = (f) => d.executeAsyncScript(`const done = arguments[0]; (${f})().then(done, (e) => done("ERR " + e.message));`);
const until = async (what, f) => { for (let i = 0; i < 40; i++) { const v = await f().catch(() => null); if (v) return v; await sleep(1000); } throw Error(`Timed out: ${what}`); };
let failed = 0;
try {
  await d.installAddon(path.resolve(process.argv[2]), true); await sleep(3000);
  const tab = await d.getWindowHandle();
  await d.executeScript('location.href = "http://127.0.0.1:8766/spicetube.user.js"');
  await d.setContext("chrome"); // Violentmonkey's own page can only be reached from here
  const confirm = (js) => d.executeAsyncScript(`const done = arguments[1], b = [...gBrowser.browsers].find((b) => b.currentURI.spec.includes("/confirm/")); if (!b) return done(""); const m = b.messageManager; m.addMessageListener("vm", function f(x) { m.removeMessageListener("vm", f); done(x.data); }); m.loadFrameScript("data:application/javascript;charset=utf-8," + encodeURIComponent(arguments[0]), false);`, `sendAsyncMessage("vm", String((() => { const { document } = content; ${js} })() || ""))`);
  await until("the install button", () => confirm('const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Install" && !b.disabled); b?.click(); return b ? "clicked" : "";'));
  await until("Script installed", () => confirm('return /Script installed/.test(document.body.textContent) ? "yes" : "";'));
  console.log("installed in Violentmonkey");
  await d.setContext("content"); await d.switchTo().window(tab);
  const open = async () => { await d.get("https://music.youtube.com/watch?v=dQw4w9WgXcQ"); await sleep(3000); await until("Spicetube", () => d.executeScript('return !!window.Spicetube?._loaded && !!document.querySelector(".spicetube-flame") && document.getElementById("spicetube-user-css")?.textContent.length > 0')); await sleep(4000); };
  await open();
  const first = await run(async () => { const s = await Spicetube._call("state"); return { items: s.items.length, on: s.items.filter((i) => i.enabled).length, extensions: s.items.filter((i) => i.type === "extension").length }; });
  console.log("first start", first); assert(first.items > 30 && first.on >= 1);
  const theme = await run(async () => { let s = await Spicetube._call("state"); for (const i of s.items.filter((i) => i.type === "extension")) await Spicetube._call("toggle", { id: i.id, on: true }); const t = s.items.find((i) => /themeNeon/.test(i.id)); s = await Spicetube._call("theme", { id: t.id, scheme: Object.keys(t.schemes)[0] }); return s.theme; });
  assert.equal(theme, "bundled/themeNeon.css");
  await open();
  const again = await run(async () => { const s = await Spicetube._call("state"), l = Object.values(Spicetube._loaded); return { theme: s.theme, ran: l.filter((x) => !x).length, failed: l.filter(Boolean).length }; });
  console.log("after a reload", again); assert.deepEqual(again, { theme, ran: first.extensions, failed: 0 });
  await d.executeScript('document.getElementById("movie_player")?.playVideo?.()'); await sleep(5000);
  console.log("song at", await d.executeScript('return document.querySelector("video")?.currentTime'), "s (GitHub's computers may not be allowed to play)");
  const ads = await d.executeScript('return [localStorage.getItem("spicetube-early"), JSON.stringify(window.JSON.parse(\'{"adPlacements":[1],"adSlots":[1],"song":1}\'))]'); // window.JSON is the page's, plain JSON the driver's own
  console.log("the player's data has", await d.executeScript('const r = document.getElementById("movie_player")?.getPlayerResponse?.(); return r ? { song: r.videoDetails?.title, ads: ["adPlacements", "adSlots", "playerAds"].filter((k) => k in r) } : "nothing"'));
  console.log("ad blocker", ads); assert.deepEqual(ads, ["custom/adBlock.js", '{"song":1}']);
  const web = await run(async () => { const a = await Spicetube._call("kugou", { title: "Never Gonna Give You Up", artist: "Rick Astley", secs: 213 }).catch((e) => ({ error: e.message })), b = await Spicetube._call("connect", { path: "pairing/generate_screen_id", query: {} }); return { lyrics: !!a.lrc, phoneSync: b.status }; });
  console.log("other sites", web); assert.equal(web.phoneSync, 200);
  const last = await run(async () => {
    const wait = (n) => new Promise((r) => setTimeout(r, n)), press = async (t) => { [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === t).click(); await wait(1500); };
    localStorage.setItem("spicetube:test", "1"); Spicetube.CustomApp.open("marketplace"); await wait(3000);
    for (const t of ["Backup & reset", "Uninstall Spicetube…", "Uninstall"]) await press(t);
    await wait(5000);
    return { says: document.querySelector(".spicetube-modal")?.innerText || "", kept: localStorage.getItem("spicetube:test"), theme: (await Spicetube._call("state")).theme };
  });
  console.log("uninstall", last); assert(/Violentmonkey/.test(last.says) && !last.kept && !last.theme);
  console.log("PASS", (await d.getCapabilities()).get("browserVersion"), process.platform);
} catch (e) { failed = 1; console.log("FAIL", e.message); }
await Promise.race([d.quit(), sleep(5000)]); server.close(); process.exit(failed);
