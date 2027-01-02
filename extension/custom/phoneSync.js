// NAME: Phone Sync
// AUTHOR: Spicetube
// DESCRIPTION: Control YouTube Music on this computer from the YouTube Music app on your phone, and see on the phone what plays here. Link the phone once with a code.
// Phone <-> YouTube's cast service <-> Spicetube's service worker (it only passes requests on) <-> this file, which acts like a TV.
// Not an official API. Learned from https://github.com/patrickkfkan/yt-cast-receiver (MIT License).
/*
MIT License

Copyright (c) Patrick Kan (yt-cast-receiver)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(() => {
  const { h, Player, Queue, PopupModal, LocalStorage, addToQueue, removeFromQueue, showNotification } = Spicetube;
  const PHONE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M4 6h16V4H4a2 2 0 0 0-2 2v11H0v3h13v-3H4V6zm19 2h-6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1zm-1 9h-4v-7h4v7z"/></svg>';
  const NAME = `Spicetube on ${{ macOS: "Mac", Windows: "Windows PC", "Chrome OS": "Chromebook" }[navigator.userAgentData?.platform] || (/^Mac/.test(navigator.platform) ? "Mac" : /^Win/.test(navigator.platform) ? "Windows PC" : "computer")}`, PLAYING = 1, PAUSED = 2, LOADING = 3;
  let off = false;

  // ---- What this computer is doing. Reads the player directly, because timers nearly stop while the window is hidden and silent.
  const alias = new Map(); // YouTube Music can swap a video for its song version, which has another id. The phone only knows its own.
  const realId = () => Player.origin?.getVideoData()?.video_id, known = (id) => alias.get(id) || id;
  const inAd = () => !!document.querySelector("#movie_player.ad-showing");
  function snapshot() {
    const id = realId(), s = Player.origin?.getPlayerState();
    if (!id || inAd() || s === -1 || s === 5) return null; // between two songs
    const muted = Player.getMute(); // phones have no mute button, so they see it as volume 0
    return { id: known(id), state: Player.isPlaying() ? PLAYING : PAUSED, position: Player.getProgress() / 1000, duration: Player.getDuration() / 1000, volume: muted ? 0 : Math.round(Player.getVolume() * 100), rate: Player.getSpeed(), at: Date.now() };
  }

  // Resolves to true when fn() is true. Checked on player events, which also come when the window is hidden.
  const checks = new Set();
  const until = (fn, ms) => new Promise((resolve) => {
    const end = (ok) => { clearTimeout(timer); checks.delete(check); resolve(ok); };
    const check = () => { if (fn()) end(true); }, timer = setTimeout(() => end(!!fn()), ms);
    checks.add(check); check();
  });
  const EVENTS = ["play", "playing", "pause", "seeked", "volumechange", "ratechange", "loadeddata", "durationchange", "ended", "timeupdate"];
  let reportTimer = 0, player = null;
  const onState = () => { if (!off) { for (const c of [...checks]) c(); report(); } };
  function onMedia(e) {
    if (Player.origin && Player.origin !== player) { player = Player.origin; player.addEventListener("onStateChange", onState); } // comes right when its state changes. Timers can be a second late in a hidden window.
    for (const c of [...checks]) c();
    if (e.type === "timeupdate") return;
    clearTimeout(reportTimer);
    if (e.type !== "ended") report();
    reportTimer = setTimeout(report, e.type === "ended" ? 2000 : 300); // the player's own state can change just after the event. After "ended", normally the next song starts first.
  }
  for (const t of EVENTS) document.addEventListener(t, onMedia, true);

  // Chrome doesn't load a page's first song while its window is hidden, only after something has played there. So the first song from the phone
  // would wait until someone looks at this window. A silent, invisible video counts as "something".
  function warmUp() {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", warmUp);
    const canvas = h("canvas", { width: 2, height: 2 }), video = h("video", { muted: true, playsInline: true });
    canvas.getContext("2d").fillRect(0, 0, 2, 2);
    video.srcObject = canvas.captureStream();
    video.play().catch(() => {}).then(() => setTimeout(() => { for (const t of video.srcObject.getTracks()) t.stop(); video.srcObject = null; }, 1000));
  }
  document.addEventListener("visibilitychange", warmUp); warmUp();

  // ---- YouTube's cast service
  async function call(path, query, body) {
    const r = await Spicetube._call("connect", { path, query, body });
    if (r.denied) throw Object.assign(Error("Chrome doesn't allow it"), { denied: true });
    return r;
  }
  // Kept, so a linked phone can find this computer again. YouTube silently stops accepting it after some days, so it is renewed before that.
  const AGE = 5 * 24 * 3600e3, KEY = "phone-sync";
  const saved = () => { try { return JSON.parse(LocalStorage.get(KEY)); } catch { return null; } };
  const old = (me) => !me?.secret || Date.now() - me.at > AGE;
  async function identity() {
    const me = saved();
    if (!old(me)) return me;
    const { screenId, screenIdSecret } = JSON.parse((await call("pairing/generate_screen_id", { enable_screen_id_secret_generation: true })).text);
    const next = { screen: screenId, secret: screenIdSecret, device: crypto.randomUUID(), at: Date.now() };
    LocalStorage.set(KEY, JSON.stringify(next));
    return next;
  }
  // The answer is a row of [length, newline, JSON list of [number, [name, data]]]
  function parse(text) {
    const out = [];
    for (let i = 0; i < text.length;) {
      const nl = text.indexOf("\n", i), n = parseInt(text.slice(i, nl), 10);
      if (nl < 0 || !(n > 0)) break;
      out.push(...JSON.parse(text.slice(nl + 1, nl + 1 + n)));
      i = nl + 1 + n;
    }
    return out;
  }

  let link = null; // the current session
  function receive(l, text) {
    const list = parse(text);
    for (const [n, [name, data, ...rest]] of list) {
      if (n <= l.aid) continue;
      l.aid = n;
      if (name === "c") l.sid = data; else if (name === "S") l.gsession = data;
      else if (Object.hasOwn(handlers, name)) try { handlers[name](data || {}, rest); } catch (e) { console.error("[Phone Sync]", name, e); }
    }
    return list.length;
  }
  async function session() {
    const me = await identity(), secret = { screenIdSecret: me.secret, enforce_screen_id_secret_validation: true };
    const token = JSON.parse((await call("pairing/get_lounge_token_batch", {}, { screen_ids: me.screen })).text).screens?.[0]?.loungeToken;
    if (!token) { LocalStorage.remove(KEY); throw Error("YouTube no longer knows this computer"); }
    const l = link = { me, token, secret, aid: -1, rid: 41000 + Math.floor(Math.random() * 9000), ofs: 0, outbox: [], sending: null, code: null };
    l.base = { device: "LOUNGE_SCREEN", id: me.device, obfuscatedGaiaId: "", name: NAME, app: "ytcr", theme: "m", capabilities: "dsp,mic,dpa,ntb", cst: "m", mdxVersion: 2, loungeIdToken: token, VER: 8, v: 2, t: 1, ...secret };
    const info = JSON.stringify({ brand: "Spicetube", model: "Computer", year: 0, os: "Windows", osVersion: "10.0", chipset: "", clientName: "TVHTML5", dialAdditionalDataSupportLevel: "unsupported", mdxDialServerType: "MDX_DIAL_SERVER_TYPE_UNKNOWN" });
    const hello = await call("bc/bind", { ...l.base, deviceInfo: info, RID: l.rid++, CVER: 1 }, { count: 0 });
    if (hello.status === 403) LocalStorage.remove(KEY);
    if (hello.status !== 200) throw Error(`YouTube answered ${hello.status}`);
    receive(l, hello.text);
    if (!l.sid || !l.gsession) throw Error("YouTube's answer was incomplete");
    wait = 1000; setMode("ready");
    let listed = 0;
    while (!off && link === l && (phones.size || !old(me))) {
      const from = Date.now(), word = SAFARI && shared()?.word;
      if (word && from - listed > 30 * 60e3) { listed = from; register(word).catch((e) => { listed = 0; console.warn("[Phone Sync]", e.message); }); }
      const r = await call("bc/bind", { ...l.base, RID: "rpc", SID: l.sid, gsessionid: l.gsession, CI: 1, AID: l.aid, TYPE: "xmlhttp" }); // answered when there is something, or empty after 25 seconds
      if (r.status !== 200) throw Error(`YouTube answered ${r.status}`);
      if (!receive(l, r.text) && Date.now() - from < 500) await rest(1000);
    }
  }
  // One request at a time, in order. What comes up meanwhile goes together in the next one.
  function send(...messages) {
    const l = link;
    if (!l) return Promise.resolve();
    l.outbox.push(...messages);
    return l.sending ??= flush(l).finally(() => { l.sending = null; });
  }
  async function flush(l) {
    while (l === link && l.sid && l.outbox.length) {
      const list = l.outbox.splice(0), messages = list.filter(([name], i) => !list.slice(i + 1).some(([later]) => later === name)); // only the newest of each kind
      const body = { count: messages.length, ofs: l.ofs };
      messages.forEach(([name, data], i) => { body[`req${i}__sc`] = name; for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) body[`req${i}_${k}`] = v; });
      l.ofs += messages.length;
      try {
        const r = await call("bc/bind", { ...l.base, SID: l.sid, gsessionid: l.gsession, RID: l.rid++, AID: l.aid }, body);
        if (r.status !== 200) throw Error(`YouTube answered ${r.status}`);
      } catch (e) { console.warn("[Phone Sync]", messages[0][0], e.message); }
    }
  }
  // ---- Phones on the same Wi-Fi, by way of Spicetube Connect. It passes on the code that the phone made up, so nobody has to type one.
  let nearby = null;
  async function meet() {
    while (!off) {
      const r = await Spicetube._call("connect", { path: "nearby", query: { first: !nearby } }).catch(() => ({})), had = nearby;
      if (off) break;
      nearby = r.name ? r : null;
      if (had?.name !== nearby?.name || had?.blocked !== nearby?.blocked) refresh();
      if (!nearby) { await new Promise((next) => setTimeout(next, 15e3)); continue; }
      for (const code of r.codes) register(code).catch((e) => { console.warn("[Phone Sync]", e.message); showNotification("Your phone couldn't connect. Try again.", true); });
    }
  }
  // Safari can't talk to Spicetube Connect. They share a secret word instead: this player is registered under it, and Spicetube Connect joins it with the phone's code as its name.
  const SAFARI = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent), HELPER = "http://127.0.0.1:38521", WORD = "phone-sync-connect", CODE = /^spicetube-code:([\w-]{1,100})$/, used = new Set();
  const shared = () => { try { return JSON.parse(LocalStorage.get(WORD)); } catch { return null; } };
  function onWord(e) {
    const { spicetubeConnect: word, name } = e.data || {};
    if (e.origin !== HELPER || !/^[\w-]{36}$/.test(word) || typeof name !== "string") return;
    LocalStorage.set(WORD, JSON.stringify({ word, name }));
    register(word).then(() => showNotification(`Connected. Phones on your Wi-Fi now find “${name}” under Cast.`), (err) => showNotification(`Couldn't connect: ${err.message}`, true));
    refresh();
  }
  if (SAFARI) addEventListener("message", onWord);
  async function register(code) {
    for (let i = 0; !link?.sid; i++) { if (i > 20) throw Error("Not connected to YouTube"); await new Promise((next) => setTimeout(next, 1000)); } // the page has only just opened
    const r = await call("pairing/register_pairing_code", {}, { access_type: "permanent", app: "ytcr", pairing_code: code, screen_id: link.me.screen, screen_name: NAME, device_id: link.me.device, ...link.secret });
    if (r.status !== 200) throw Error(`YouTube answered ${r.status}`);
  }

  let wait = 1000, wake = () => {};
  const rest = (ms) => new Promise((r) => { wake = r; setTimeout(r, ms); });
  async function run() {
    while (!off) {
      try { await session(); } catch (e) { if (off) break; setMode(e.denied ? "denied" : "offline"); console.warn("[Phone Sync]", e.message); await rest(wait); wait = Math.min(wait * 2, 60e3); }
      link = null;
    }
  }

  // ---- The phone's queue. YouTube also makes lists out of songs that were started here; those aren't followed.
  const list = { id: null, ids: [], index: -1, current: null, following: false };
  const phones = new Map();
  let last = null, asked = 0, loading = 0, volumeAt = 0, cpn = "", adShown = false;
  const playerData = (s) => ({ currentTime: s.position, duration: s.duration, loadedTime: s.duration, seekableStartTime: 0, seekableEndTime: s.duration, state: s.state, cpn });
  const nowPlaying = (s) => ["nowPlaying", s ? { ...playerData(s), videoId: s.id, listId: list.index >= 0 ? list.id : null, currentIndex: list.index >= 0 ? list.index : null, ctt: list.ctt, params: list.params } : {}];
  const NAV = ["onHasPreviousNextChanged", { hasPrevious: true, hasNext: true }]; // where the phone's queue ends, YouTube Music here picks what comes next
  const volumeOf = (s) => ["onVolumeChanged", { volume: s.volume, muted: false }];

  /** Tells the phone what changed here, for example because someone pressed pause on this computer */
  function report(everything) {
    if (loading || !link) return; // still changing to the song the phone asked for
    const s = snapshot(), all = everything === true;
    if (!s && inAd() && list.current && phones.size && !adShown) { adShown = true; last = null; send(["onStateChange", playerData({ state: PLAYING, position: 0, duration: 0 })]); } // or the phone shows that it is loading until the ad ends
    if (!s) return;
    adShown = false;
    if (s.id !== list.current) {
      const after = list.ids.indexOf(s.id, list.index + 1), i = after >= 0 ? after : list.ids.indexOf(s.id);
      if (i < 0) list.following = false;
      Object.assign(list, { index: i, current: s.id, ctt: null, params: null });
      mirror();
    }
    const was = last, messages = [];
    last = s;
    if (!phones.size) return;
    if (s.id !== was?.id) cpn = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const expected = was && was.position + (was.state === PLAYING ? (s.at - was.at) / 1000 * was.rate : 0);
    if (!all && s.id === was?.id && s.state !== was.state) send(["onStateChange", playerData(s)]); // by itself, because YouTube takes much longer over nowPlaying
    if (all || s.id !== was?.id || s.state !== was.state) messages.push(nowPlaying(s), NAV, ["onStateChange", playerData(s)]);
    else if (s.duration !== was.duration || Math.abs(expected - s.position) > 1.5) messages.push(["onStateChange", playerData(s)]);
    if ((all || s.volume !== was?.volume) && Date.now() - volumeAt > 1000) messages.push(volumeOf(s)); // not while the phone's slider moves
    if (messages.length) send(...messages);
  }

  async function play(position) {
    const mine = loading = ++asked, id = list.current;
    cpn = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const s = { id, state: LOADING, position, duration: 0 };
    send(nowPlaying(s), ["onStateChange", playerData(s)]); // the phone shows the new song right away, not only once it plays
    const ok = await load(id, position).catch((e) => { console.error("[Phone Sync]", e); return false; });
    if (mine !== loading) return; // the phone has already picked another song
    loading = 0; adShown = false;
    if (!ok) send(["onStateChange", playerData({ state: PAUSED, position, duration: 0 })]);
    if (!ok) showNotification("Couldn't start the song from your phone. Click anywhere in YouTube Music, then try again.", true, 8000);
    const playing = snapshot();
    if (ok && playing) send(["onStateChange", playerData(playing)]); // by itself, because YouTube takes much longer over nowPlaying
    report(true); mirror(0);
  }
  async function load(id, position) {
    if (!(await until(() => Player.origin && document.querySelector("ytmusic-app")?.handleNavigationEndpoint, 20e3))) return false; // the page has only just opened
    const before = realId(), mine = asked;
    if (before && known(before) === id) { Player.seek(position * 1000); Player.play(); return until(() => Player.isPlaying(), 5000); }
    // Both start at once. Nothing may ask YouTube for something before the song, because that is what made the phone slower than a click here.
    const there = Queue.items.map((t) => known(t?.id)), after = there.indexOf(id, Queue.index + 1), at = after >= 0 ? after : there.lastIndexOf(id);
    if (at >= 0 && at !== Queue.index) Queue.jump(at);
    else { mirrored = []; Player.playUri(`ytmusic:track:${id}`); }
    if (!(await until(() => { const now = realId(); return now && (now === id || now !== before) && (Player.origin.getPlayerState() === PLAYING || inAd()); }, 20e3)) || mine !== asked) return false; // or the phone has already picked another song
    const now = realId();
    if (now !== id && !inAd()) alias.set(now, id);
    // Opening a song builds a new queue but keeps the old place in it, so "next" would go nowhere
    const place = () => Queue.items.findIndex((t) => t?.id === now);
    until(() => realId() !== now || place() >= 0, 15e3).then(() => { if (realId() === now && place() >= 0 && Queue.items[Queue.index]?.id !== now) Queue.jump(place()); });
    if (position > 2) until(() => !inAd() && Player.getDuration() > 0, 90e3).then((ok) => { if (ok && realId() === now) Player.seek(position * 1000); });
    return true;
  }
  function step(d) {
    let i = list.index + d;
    while (gone.has(list.ids[i])) i += d;
    if (!list.following || list.index < 0 || !list.ids[i]) return d > 0 ? Player.next() : Player.back();
    Object.assign(list, { index: i, current: list.ids[i], ctt: null, params: null });
    play(0);
  }

  // Puts the phone's upcoming songs in the queue here, so songs follow each other without waiting for the phone
  let mirrored = [], mirrorTimer = 0;
  const gone = new Set(); // songs that YouTube doesn't have any more
  function mirror(ms = 800) { clearTimeout(mirrorTimer); mirrorTimer = setTimeout(() => fill().catch((e) => console.error("[Phone Sync]", e)), ms); }
  async function fill() {
    if (loading || !list.following || list.index < 0) return;
    const { current } = list, ids = list.ids.slice(list.index + 1, list.index + 51).filter((id) => !gone.has(id)), playing = () => known(realId());
    if (!(await until(() => playing() !== current || (Queue.index >= 0 && known(Queue.items[Queue.index]?.id) === current), 15e3)) || playing() !== current) return;
    const coming = Queue.nextTracks, before = coming.filter((t) => t && mirrored.includes(known(t.id)));
    mirrored = ids;
    if (ids.every((id, i) => known(coming[i]?.id) === id) && before.every((t) => ids.includes(known(t.id)))) return;
    if (before.length) await removeFromQueue(before.map((t) => t.uri));
    if (!ids.length) return;
    const size = Queue.items.length;
    const added = await addToQueue(ids, { next: true });
    for (const id of ids) if (!added.includes(id)) gone.add(id);
    if (Queue.items.length - size === added.length) Queue.nextTracks.slice(0, added.length).forEach((t, i) => { if (t && t.id !== added[i]) alias.set(t.id, added[i]); });
  }

  // ---- What the phone asks for
  const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
  const number = (v, max) => { const n = parseFloat(v); return n >= 0 ? Math.min(n, max) : 0; };
  const FROM_PHONE = ["PLAYLIST_SET", "PLAYLIST_ADDED", "VIDEO_ADDED", "VIDEO_REMOVED", "VIDEO_SELECTED"];
  const isId = (id) => /^[\w-]{11}$/.test(id);
  const handlers = {
    loungeStatus(data) {
      const devices = json(data.devices);
      if (!devices) return;
      const remotes = devices.filter((d) => d.type === "REMOTE_CONTROL" && d.id), codeOf = (d) => CODE.exec(d.name)?.[1];
      for (const d of remotes) if (codeOf(d) && !used.has(d.id)) { used.add(d.id); register(codeOf(d)).catch((e) => { console.warn("[Phone Sync]", e.message); showNotification("Your phone couldn't connect. Try again.", true); }); }
      const here = new Map(remotes.filter((d) => !codeOf(d)).map((d) => [d.id, d.name || d.clientName || "Phone"]));
      const joined = [...here.keys()].filter((id) => !phones.has(id)), left = [...phones.keys()].filter((id) => !here.has(id));
      phones.clear();
      for (const [id, name] of here) phones.set(id, name);
      if (joined.length) {
        showNotification(`${here.get(joined[0])} connected`);
        send(["onAutoplayModeChanged", { autoplayMode: "UNSUPPORTED" }], NAV);
        report(true);
      }
      // A phone that goes to sleep also leaves. Only pressing Disconnect pauses the music.
      if (left.length && !phones.size && json(data.connectionEventDetails)?.ui === "true") Player.pause();
      if (joined.length || left.length) refresh();
    },
    getNowPlaying: () => send(nowPlaying(snapshot())),
    getVolume: () => send(volumeOf({ volume: Player.getMute() ? 0 : Math.round(Player.getVolume() * 100) })),
    setPlaylist(data) {
      const { current, index } = list;
      if (!data.listId) return Object.assign(list, { id: null, ids: [], index: -1, current: null, following: false });
      Object.assign(list, { id: data.listId, ids: (data.videoIds || "").split(",").filter(isId), following: true });
      if (!isId(data.videoId) || data.currentIndex === undefined) return; // the queue changed while something else plays here
      Object.assign(list, { current: data.videoId, index: parseInt(data.currentIndex, 10) || 0, ctt: data.ctt, params: data.params });
      if (list.current !== current || list.index !== index || !snapshot()) play(number(data.currentTime, 1e6));
      else { report(true); mirror(); }
    },
    updatePlaylist(data) {
      if (!data.listId) return handlers.setPlaylist(data);
      Object.assign(list, { id: data.listId, ids: (data.videoIds || "").split(",").filter(isId) });
      list.index = list.ids.indexOf(list.current);
      if (FROM_PHONE.includes(json(data.eventDetails)?.eventType)) list.following = true;
      report(true); mirror();
    },
    play: () => (list.current && !loading && !snapshot() && !inAd() ? play(0) : Player.play()), // nothing loaded here yet
    pause: () => Player.pause(), stopVideo: () => Player.pause(),
    next: () => step(1), previous: () => step(-1),
    seekTo: (data) => Player.origin?.seekTo(number(data.newTime, 1e6), true),
    setVolume(data) { volumeAt = Date.now(); Player.setVolume(number(data.volume, 100) / 100); if (data.muted === "true") Player.setMute(true); },
  };

  // ---- Button and window
  let mode = "starting"; // starting, busy (another window has it), denied, offline or ready
  function setMode(next) { if (mode !== next) { mode = next; refresh(); } }
  function refresh() {
    btn.active = phones.size > 0 && mode === "ready";
    btn.label = btn.active ? `Phone Sync: ${[...phones.values()].join(", ")}` : "Phone Sync";
    if (box.isConnected) draw();
  }
  const box = h("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } });
  const P = (...c) => h("p", { style: { margin: 0 } }, ...c), B = (s) => h("b", {}, s);
  const action = (label, onclick) => h("button", { className: "spicetube-btn", style: { border: "1px solid currentColor", padding: "0 14px", alignSelf: "flex-start" }, onclick }, label);
  async function code() {
    const l = link;
    if (!l) throw Error("Not connected to YouTube.");
    if (l.code && Date.now() - l.code.at < 4 * 60e3) return l.code.text;
    const r = await call("pairing/get_pairing_code", { ctx: "pair" }, { access_type: "permanent", app: "ytcr", lounge_token: l.token, screen_id: l.me.screen, screen_name: NAME, device_id: l.me.device, ...l.secret });
    const text = r.text.replace(/\D/g, "");
    if (r.status !== 200 || text.length !== 12) throw Error("YouTube didn't give a code. Try again.");
    l.code = { text, at: Date.now() };
    return text;
  }
  function draw() {
    const again = action("Try again", () => { wait = 1000; wake(); });
    if (mode === "busy") return box.replaceChildren(P("Another YouTube Music window is already using Phone Sync. Close it to use this one."));
    if (mode === "denied") return box.replaceChildren(P("Chrome doesn't let Spicetube reach YouTube's cast service. Open chrome://extensions, click Details on Spicetube, and under Site access allow www.youtube.com (or all the listed sites)."), again);
    if (mode !== "ready") return box.replaceChildren(P(mode === "starting" ? "Connecting to YouTube…" : "Can't reach YouTube. Trying again soon."), again);
    if (phones.size) return box.replaceChildren(P(B([...phones.values()].join(", ")), " is connected."), P("Play, pause, skip, seek and volume work from both. To stop, tap Cast on the phone and disconnect."));
    const list = [];
    if (nearby?.blocked) list.push(P(B("macOS is blocking Spicetube Connect, so phones can't find this Mac. "), "Open System Settings → Privacy & Security → Local Network and turn on Spicetube Connect."));
    else if (nearby) list.push(P("On your phone, on the same Wi-Fi, open YouTube Music, tap the Cast icon at the top and choose ", B(nearby.name), "."));
    const mac = SAFARI && shared(), connect = () => action(mac ? "Connect again" : "Connect this Mac", () => window.open(`${HELPER}/safari`, "spicetube-connect", "popup,width=420,height=200"));
    if (mac) list.push(P("On your phone, on the same Wi-Fi, open YouTube Music, tap the Cast icon at the top and choose ", B(mac.name), "."), P("Not there? The helper may have been removed or replaced."), connect());
    else if (SAFARI) list.push(P(B("On the same Wi-Fi, without a code: "), "this needs a small helper on your Mac. If you don't have it yet, open Terminal and run this:"), h("code", { style: { userSelect: "all", overflowWrap: "anywhere" } }, "curl -fsSL https://spicetube.in/install.sh | bash -s safari"), P("Then press this once:"), connect());
    const show = action("Show TV code", async () => {
      show.disabled = true;
      try { show.replaceWith(h("b", { style: { fontSize: "22px", letterSpacing: "1px", userSelect: "all" } }, (await code()).replace(/(\d{3})(?=\d)/g, "$1 "))); } catch (e) { show.disabled = false; showNotification(e.message, true); }
    });
    box.replaceChildren(...list, P(B(nearby || SAFARI ? "On another network: " : "First time: "), "in YouTube Music on your phone, tap Cast, then “Link with TV code” or “Add a device”, and enter this code:"), show,
      P(B("After that: "), "tap Cast and look for ", B(NAME), ". If it isn't there, use a new code."),
      ...(nearby || SAFARI ? [] : [P("No place for a code on your phone? Install Spicetube Connect on this computer (Mac or Windows). Then phones on the same Wi-Fi find it without a code.")]),
      P("Keep YouTube Music open on this computer. The phone can be on the same Wi-Fi or any other network."));
  }
  const btn = new Spicetube.Playbar.Button("Phone Sync", PHONE, () => { draw(); PopupModal.display({ title: "Phone Sync", content: box }); });

  // One window at a time. The next one gets its turn when this one closes.
  const stop = new AbortController(), slow = setTimeout(() => setMode("busy"), 1500);
  navigator.locks.request("spicetube-phone-sync", { signal: stop.signal }, () => { clearTimeout(slow); setMode("starting"); meet(); return run(); }).catch(() => {});
  addEventListener("spicetube:disable", function disable(e) {
    if (e.detail !== "custom/phoneSync.js") return;
    e.preventDefault(); removeEventListener("spicetube:disable", disable); removeEventListener("message", onWord);
    send(["loungeScreenDisconnected", {}]);
    off = true; stop.abort(); wake(); clearTimeout(slow); clearTimeout(reportTimer); clearTimeout(mirrorTimer); btn.deregister();
    for (const t of EVENTS) document.removeEventListener(t, onMedia, true);
    document.removeEventListener("visibilitychange", warmUp); player?.removeEventListener("onStateChange", onState);
  });
})();
