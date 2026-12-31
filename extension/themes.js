// The Themes page: every color scheme of every theme as a card with a small picture of YouTube Music, and a large view to scroll through.
// The pictures are drawn from the scheme's own colors, so nothing has to be installed to see them.
(() => {
  const S = window.Spicetube, M = S?._market;
  if (!M || S._themes) return;
  S._themes = true;
  const { h } = S;
  let near = null, byKey = new Map(), root = null, state = null, comm = null, open = "", query = "", filter = "all", all = [], watch = null, items = [], cur = "", note = "";

  // ---- Colors. sw.js does the same, more carefully, to the real page.
  const rgb = (c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const light = (c) => rgb(c).reduce((sum, v, i) => sum + ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const readable = (c, bg, least) => (contrast(c, bg) >= least ? c : contrast("ffffff", bg) > contrast("000000", bg) ? "ffffff" : "000000");
  // Color words to search by, from the button color and the background
  const hue = (c) => {
    const [r, g, b] = rgb(c), top = Math.max(r, g, b), d = top - Math.min(r, g, b);
    if (d < 28 || d / top < 0.15) return top > 200 ? "white grey gray" : top < 40 ? "black" : "grey gray";
    const at = ((top === r ? (g - b) / d + 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360;
    return [[14, "red"], [44, top < 150 ? "brown" : "orange"], [68, "yellow"], [160, "green"], [192, "teal cyan"], [250, "blue"], [288, "purple"], [342, "pink"], [361, "red"]].find(([end]) => at < end)[1];
  };
  const hues = (look) => `${hue(look.button)} ${hue(look.main)}`;
  function complete(c) {
    const main = c.main || "030303", text = readable(c.text || "ffffff", main, 4.5), button = c.button || "ff0033";
    const card = c.card || c["main-elevated"] || mix(main, text, 0.12), player = c.player || c["main-elevated"] || mix(main, text, 0.08), side = c.sidebar || main;
    const sub = c.subtext && contrast(c.subtext, main) >= 4 ? c.subtext : mix(text, main, 0.3);
    return { main, text, sub, side, player, card, button: contrast(button, main) >= 2.5 ? button : text, accent: c["button-active"] || button, active: c["tab-active"] || c.highlight || card, "on-side": readable(text, side, 4.5), "on-player": readable(text, player, 4.5), "on-card": readable(text, card, 4.5), "on-button": readable(main, button, 3) };
  }

  // ---- The picture. Everything is in em, and the font size follows the width, so the small and the large one are the same thing.
  const COVERS = [["button", "accent"], ["accent", "card"], ["text", "button"], ["card", "accent"], ["button", "text"], ["accent", "main"]];
  function picture(t) {
    const c = t.look, vars = Object.entries(c).map(([k, v]) => `--${k}:#${v}`).join(";");
    const cover = (n) => { const [a, b] = COVERS[n % COVERS.length]; return h("i", { className: "tm-cover", style: `background:${n % 2 ? `radial-gradient(circle at 30% 30%,var(--${a}) 0 34%,var(--${b}) 35%)` : `linear-gradient(${35 + n * 40}deg,var(--${a}) 0 48%,var(--${b}) 49%)`}` }); };
    const item = ([name, artist], n) => h("div", { className: "tm-item" }, cover(n), h("b", {}, name), h("span", {}, artist));
    return h("div", { className: `tm-pic tm-${t.layout}`, style: vars, ariaHidden: "true" }, h("div", { className: "tm-app" },
      h("div", { className: "tm-top" }, h("i", { className: "tm-logo" }), h("strong", {}, "Music"), h("div", { className: "tm-find" }, "Search songs, albums, artists"), h("i", { className: "tm-me" })),
      h("div", { className: "tm-side" }, ["Home", "Explore", "Library", "", "Liked Music", "Road Trip", "Focus"].map((x, n) => (x ? h("div", { className: n ? "" : "on" }, h("i"), x) : h("hr")))),
      h("div", { className: "tm-main" },
        h("div", { className: "tm-chips" }, ["Relax", "Workout", "Energize", "Focus"].map((x, n) => h("span", { className: n ? "" : "on" }, x))),
        h("h4", {}, "Listen again"), h("div", { className: "tm-row" }, [["Midnight Drive", "Nova Lane"], ["Paper Planes", "The Harbors"], ["Slow Motion", "June West"], ["Golden Hour", "Atlas & I"], ["Low Tide", "Marlowe"]].map(item)),
        h("h4", { className: "tm-list-h" }, "Quick picks"), h("div", { className: "tm-list" }, [["Afterglow", "Nova Lane"], ["Static Hearts", "Vera Moon"], ["Long Way Home", "The Harbors"], ["Satellites", "Kite Club"]].map(([a, b], n) => h("div", {}, cover(n + 2), h("p", {}, h("b", {}, a), h("span", {}, b)))))),
      h("div", { className: "tm-bar" }, h("u"), h("em", {}, "⏮"), h("em", { className: "go" }, "▶"), h("em", {}, "⏭"), cover(0), h("p", {}, h("b", {}, "Midnight Drive"), h("span", {}, "Nova Lane")))));
  }

  // ---- The list: one entry for each color scheme
  const LAYOUTS = { "themeFloating.css": "float", "themeMagazine.css": "mag", "themeSoft.css": "soft", "themeTerminal.css": "term", "themeNeon.css": "neon", "themeRetro.css": "retro", "themePop.css": "pop", "themeGallery.css": "gallery" };
  function collect() {
    const entry = (t) => { const look = complete(t.colors), l = light(look.main) > 0.3; return { ...t, look, light: l, group: t.group || (l ? "Light colors" : "Dark colors"), hues: hues(look) }; };
    const seen = new Set(), fresh = (c) => { const k = ["main", "sidebar", "text", "button"].map((x) => (c[x] || "").toLowerCase()).join(); return c.main && c.text && !seen.has(k) && seen.add(k); }; // many GitHub themes are copies of each other
    const own = state.items.filter((i) => i.type === "theme" && !(i.url && comm?.items.some((c) => c.url === i.url))).flatMap((i) => {
      const file = i.id.split("/").pop(), plain = i.id.endsWith("/palettes.ini"), names = Object.entries(i.schemes || {});
      return (names.length ? names : [["", {}]]).map(([scheme, colors]) => (fresh(colors), entry({
        key: `${i.id}|${scheme}`, id: i.id, scheme, colors, layout: LAYOUTS[file] || "plain", name: plain ? scheme : names.length > 1 ? `${M.title(i.name)} ${scheme}` : M.title(i.name),
        group: plain ? "" : LAYOUTS[file] ? "Full themes" : "Added by you", about: plain ? "Changes the colors. The layout stays the same." : i.description, by: M.by(i.author),
      })));
    });
    const shared = (comm?.items || []).filter((c) => c.type === "theme" && !/spicetify/i.test(M.title(c.name))).flatMap((c) => {
      const more = { url: c.url, shared: c, layout: "plain", by: M.by(c.author), repo: c.repo }, name = M.title(c.name);
      if (!c.schemes) return [entry({ ...more, key: c.url, colors: c.colors || c.palette || {}, name, group: c.colors ? "" : "Full themes", about: c.colors ? "Changes the colors. The layout stays the same." : `${c.description} The picture only shows its colors.` })];
      return Object.entries(c.schemes).filter(([, colors]) => fresh(colors)).map(([scheme, colors], _, left) => entry({ ...more, key: `${c.url}|${scheme}`, scheme, colors, name: left.length > 1 ? `${name}: ${M.title(scheme).replace(/^./, (x) => x.toUpperCase())}` : name, about: "Changes the colors. The layout stays the same." }));
    });
    const order = Object.keys(GROUPS);
    all = [...own, ...shared].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)); // keeps the order within a group
    byKey = new Map(all.map((t) => [t.key, t]));
  }
  const GROUPS = { "Added by you": "", "Full themes": "Change the layout, the shapes and the colors", "Dark colors": "Keep the layout and change the colors", "Light colors": "Keep the layout and change the colors" };
  const grouped = () => items.flatMap((t, i) => (t.group === items[i - 1]?.group ? [small(t)] : [h("h2", { className: "tm-group" }, t.group, GROUPS[t.group] && h("small", {}, GROUPS[t.group])), small(t)]));
  const FILTERS = { all: ["All", () => true], looks: ["Full themes", (t) => t.group === "Full themes"], dark: ["Dark", (t) => !t.light], light: ["Light", (t) => t.light] };
  const shown = () => all.filter((t) => FILTERS[filter][1](t) && `${t.name} ${t.by} ${t.group} ${t.light ? "light" : "dark"} ${t.hues}`.toLowerCase().includes(query.trim().toLowerCase()));
  function isOn(t) {
    const id = t.shared ? state.items.find((i) => i.url === t.url)?.id : t.id, item = id && state.theme === id && state.items.find((i) => i.id === id);
    if (!item) return false;
    return (t.shared && t.scheme === undefined) || t.scheme === (item.schemes?.[state.scheme] ? state.scheme : Object.keys(item.schemes || {})[0] || "");
  }

  // ---- Installing
  async function use(t, button) {
    button.disabled = true;
    const have = t.shared && state.items.find((i) => i.url === t.url);
    const ok = isOn(t) ? await M.pickTheme({}) : t.shared && !have ? await M.installCommunity(t.shared, t.scheme, t.name) : await M.pickTheme({ id: have?.id || t.id, scheme: t.scheme });
    if (ok) { const on = !isOn(t); state = ok; if (on && (!t.shared || have)) S.showNotification(`${t.name} is on`); }
    button.disabled = false;
    if (root?.isConnected) root.querySelectorAll("[data-key]").forEach((b) => label(b, byKey.get(b.dataset.key)));
  }
  function label(b, t) {
    const on = isOn(t);
    b.textContent = on ? "Turn off" : "Install"; b.ariaLabel = `${on ? "Turn off" : "Install"} ${t.name}`; b.classList.toggle("primary", !on);
    b.closest(".tm-card, .tm-big")?.classList.toggle("on", on);
  }
  const installButton = (t) => h("button", { className: "sm-btn", "data-key": t.key, onclick: (e) => { e.stopPropagation(); use(t, e.currentTarget); } });

  // ---- The page
  const CSS = `
  .tm{min-height:100%}.tm.one{display:grid;grid-template-columns:172px minmax(0,1fr)}.tm:not(.one) .tm-nav{display:none}.tm:not(.one) .tm-body{padding-left:36px}
  .tm-nav{position:sticky;top:0;align-self:start;overflow:hidden}
  .tm-nav button{all:unset;cursor:pointer;position:absolute;left:14px;top:calc(50% - 19px);display:flex;align-items:center;gap:11px;height:38px;transition:transform .28s var(--spicetube-ease)}
  .tm-nav i{flex:none;box-sizing:border-box;width:38px;height:38px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgb(0 0 0/.35);transform:scale(var(--s));opacity:var(--o);filter:blur(var(--b));transition:transform .28s var(--spicetube-ease),opacity .28s,filter .28s}
  .tm-nav button:not(.on):hover i{opacity:1;filter:none;transform:scale(.72)}.tm-nav button:focus-visible{outline:none}.tm-nav button:focus-visible i{outline:2px solid var(--spice-text);outline-offset:2px}
  .tm-nav span{display:none;width:100px;font:700 13px/1.25 Roboto,sans-serif;overflow-wrap:anywhere}.tm-nav .on span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;animation:spicetube-in .2s ease-out;--from:none}
  html.spicetube-lite .tm-nav i{filter:none}html.spicetube-lite .tm-nav *{transition:none;animation:none}@media (prefers-reduced-motion:reduce){.tm-nav *{transition:none!important;animation:none!important}}
  .tm-body{min-width:0;padding:0 36px 60px 12px}.tm-note{color:var(--spice-subtext)}
  .tm-head{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;padding:20px 0 14px;background:var(--spice-main,#030303)}
  .tm-head h1{font-size:32px;line-height:1.2;font-weight:700;margin:0}.tm-head input{margin-left:auto;width:min(260px,100%);box-sizing:border-box;background:rgba(var(--spice-rgb-text),.08);color:var(--spice-text);border:1px solid rgba(var(--spice-rgb-text),.15);border-radius:20px;padding:10px 16px;font:14px Roboto,sans-serif}
  .tm-head .sm-tabs{margin:0;width:100%;flex-wrap:wrap}
  .tm-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:52px 40px;padding-top:12px;max-width:1720px}
  .tm-group{grid-column:1/-1;margin:20px 3px -22px;font-size:22px;line-height:1.3;font-weight:700}.tm-group:first-child{margin-top:0}.tm-group small{display:block;margin-top:2px;font-size:14px;font-weight:400;color:var(--spice-subtext)}
  .tm-card{content-visibility:auto;contain-intrinsic-size:auto 330px;min-width:0;padding:3px}
  .tm-see{all:unset;display:block;cursor:pointer;width:100%;border-radius:12px}.tm-see .tm-pic{transition:box-shadow .15s}.tm-see:hover .tm-pic{box-shadow:0 0 0 2px var(--spice-text)}
  .tm-card .sm-row{padding:16px 2px 0}.tm-card .sm-btn.primary{background:rgba(var(--spice-rgb-text),.1);color:var(--spice-text)}.tm-card:is(:hover,:focus-within) .sm-btn.primary{background:var(--spice-text);color:var(--spice-on-text,var(--spice-main))}
  /* Small pictures leave out the fine print and draw the rest larger, so what differs between themes is easy to see */
  .tm-card .tm-app{font-size:2.15cqw;grid-template-columns:11.500em minmax(0,1fr)}.tm-card :is(.tm-chips,.tm-list,.tm-list-h,.tm-item :is(b,span),.tm-side hr,.tm-side hr~div){display:none}.tm-card .tm-main{padding-top:.4em}.tm-card .tm-find{width:20em}.tm-card .tm-top strong{width:5.600em}.tm-card .tm-item,.tm-card .tm-item .tm-cover{width:11em}.tm-card .tm-item .tm-cover{height:11em}.tm-card .tm-pic{outline:1px solid rgba(var(--spice-rgb-text),.13)}
  .tm-card h3{margin:0;font-size:17px;line-height:1.3;font-weight:500;overflow-wrap:anywhere}
  .tm-card.on .tm-pic,.tm-big.on .tm-pic{box-shadow:0 0 0 2px var(--spice-button)}
  .tm-big{box-sizing:border-box;height:var(--tm-h);padding:8px 3px 26px;display:flex;flex-direction:column;gap:14px;scroll-margin-top:var(--tm-top);content-visibility:auto;contain-intrinsic-size:auto var(--tm-h)}
  .tm-big .sm-row{align-items:flex-end}.tm-big h3{font-size:24px;font-weight:700;margin:0}.tm-big .sm-row p{margin:2px 0 0;color:var(--spice-subtext)}.tm-big a{color:inherit}
  .tm-fit{flex:1;min-height:0;container-type:size;display:grid;justify-items:start}.tm-fit .tm-pic{width:min(100cqw,160cqh)}
  .tm-pic{container-type:inline-size;aspect-ratio:16/10;border-radius:12px;overflow:hidden;background:var(--main);color:var(--text);text-align:left;font-family:Roboto,sans-serif}
  .tm-app{font-size:1.45cqw;line-height:1.3;height:100%;display:grid;grid:5.200em minmax(0,1fr) 6em/14em minmax(0,1fr);user-select:none}
  .tm-pic :is(b,span,p,h4,strong){margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tm-pic b{font-weight:500}.tm-pic span{color:var(--sub)}.tm-pic i{display:block;flex:none}
  .tm-top{grid-column:1/-1;display:flex;align-items:center;gap:.7em;padding:0 2em}.tm-logo{width:1.700em;height:1.700em;border-radius:50%;background:var(--button)}.tm-top strong{font-size:1.4em;width:7.400em}
  .tm-find{background:var(--card);color:var(--on-card);opacity:.9;border-radius:.7em;padding:.7em 1.200em;width:26em}.tm-me{width:2.200em;height:2.200em;border-radius:50%;background:var(--accent);margin-left:auto}
  .tm-side{background:var(--side);color:var(--on-side);padding:1em .8em}.tm-side div{display:flex;align-items:center;gap:.9em;padding:.75em .9em;border-radius:.6em}.tm-side .on{background:var(--active)}.tm-side i{width:1.200em;height:1.200em;border-radius:.3em;background:currentColor;opacity:.75}.tm-side hr{border:0;border-top:1px solid currentColor;opacity:.18;margin:.8em}
  .tm-main{padding:1em 0 0 2.400em;overflow:hidden;min-width:0}.tm-chips{display:flex;gap:.7em}.tm-chips span{background:var(--card);color:var(--on-card);padding:.5em 1.100em;border-radius:.6em}.tm-chips .on{background:var(--text);color:var(--main)}
  .tm-main h4{font-size:1.800em;font-weight:700;margin:.8em 0 .5em}.tm-row{display:flex;gap:1.300em}.tm-item{flex:none;width:9.400em;display:grid}.tm-cover{border-radius:.4em}.tm-item .tm-cover{width:9.400em;height:9.400em;margin-bottom:.5em}
  .tm-list{display:grid;grid-template-columns:1fr 1fr;gap:.8em 2em;padding-right:2em}.tm-list>div,.tm-bar{display:flex;align-items:center;gap:.9em}.tm-list .tm-cover{width:3.200em;height:3.200em}:is(.tm-list,.tm-bar) p{display:grid;min-width:0}
  .tm-bar{grid-column:1/-1;position:relative;background:var(--player);color:var(--on-player);padding:0 2em}.tm-bar u{position:absolute;inset:0 62% auto 0;height:.25em;background:var(--button)}.tm-bar em{font-style:normal;font-size:1.300em}.tm-bar .go{display:grid;place-items:center;width:2.300em;height:2.300em;font-size:1.200em;border-radius:50%;background:var(--button);color:var(--on-button)}.tm-bar .tm-cover{width:3.400em;height:3.400em;margin-left:1.500em}.tm-bar span{color:inherit;opacity:.75}
  .tm-float .tm-side{margin-left:.7em;border-radius:1em;margin-bottom:.7em}.tm-float .tm-bar{margin:0 .7em .7em;border-radius:1em;overflow:hidden}.tm-float .tm-cover{border-radius:.8em}.tm-float .tm-find{border-radius:3em}
  .tm-mag :is(h4,.tm-item b,.tm-bar b){font-family:ui-serif,"New York",Georgia,serif}.tm-mag h4{font-size:2.500em;font-weight:600;margin:.5em 0 .35em}.tm-mag :is(.tm-cover,.tm-chips span){border-radius:0}.tm-mag .tm-side .on{background:none;box-shadow:inset 2px 0 var(--button);border-radius:0}.tm-mag .tm-find{background:none;border-bottom:1px solid var(--sub);border-radius:0;color:var(--sub)}.tm-mag .tm-side{border-right:1px solid rgb(from var(--text) r g b/.15)}
  .tm-soft{font-family:ui-rounded,"SF Pro Rounded",Nunito,Quicksand,sans-serif}.tm-soft .tm-item .tm-cover{border-radius:1.500em}.tm-soft .tm-cover{border-radius:.9em}.tm-soft :is(.tm-find,.tm-chips span,.tm-side div){border-radius:3em}.tm-soft .tm-bar{border-radius:2em 2em 0 0;overflow:hidden}.tm-soft .tm-side{border-radius:0 2em 0 0}
  .tm-term{font-family:ui-monospace,Menlo,Consolas,monospace}.tm-term .tm-app *{border-radius:0}.tm-term h4{font-size:1.400em}.tm-term h4::before{content:"> ";color:var(--button)}.tm-term .tm-side{border:solid rgb(from var(--button) r g b/.35);border-width:1px 1px 0 0}.tm-term .tm-bar{border-top:1px solid rgb(from var(--button) r g b/.35)}
  .tm-neon h4{color:var(--button);text-shadow:0 0 .7em var(--button)}.tm-neon .tm-item .tm-cover{border-radius:.8em;box-shadow:0 0 0 1px var(--button)}.tm-neon .tm-item:first-child .tm-cover{box-shadow:0 0 0 2px var(--button),0 0 1.800em var(--button)}.tm-neon .tm-find{border-radius:3em;box-shadow:0 0 0 1px var(--button)}.tm-neon .tm-bar{box-shadow:0 -1px var(--button),0 -.6em 2em rgb(from var(--button) r g b/.2)}.tm-neon .go{box-shadow:0 0 1.200em var(--button)}.tm-neon .tm-side .on{box-shadow:inset 0 0 0 1px var(--button)}
  .tm-retro{font-family:Tahoma,Geneva,Verdana,sans-serif}.tm-retro .tm-app :is(.tm-cover,.tm-find,.tm-chips span,.tm-side div){border-radius:0}.tm-retro :is(.tm-side,.tm-chips span,.tm-item .tm-cover,.tm-bar){box-shadow:inset 1px 1px rgb(255 255 255/.6),inset -1px -1px rgb(0 0 0/.55)}.tm-retro .tm-item .tm-cover{border:.35em solid var(--card);box-sizing:border-box;outline:1px solid rgb(0 0 0/.35)}.tm-retro h4{display:table;font-size:1.400em;background:var(--button);color:var(--on-button);padding:.15em .6em}.tm-retro .tm-find{box-shadow:inset 1px 1px rgb(0 0 0/.55),inset -1px -1px rgb(255 255 255/.55)}
  .tm-pop h4{font-weight:900;font-size:2.200em;letter-spacing:-.03em;margin:.6em 0 .5em}.tm-pop .tm-item .tm-cover{border-radius:1em;box-shadow:0 0 0 .2em var(--text),.4em .4em 0 .2em var(--text);margin-bottom:1em}.tm-pop .tm-item{width:9.900em;padding-left:.3em}.tm-pop .tm-row{padding-top:.3em}.tm-pop .tm-find{border:.2em solid var(--text);border-radius:1em}.tm-pop .tm-side{border-right:.2em solid var(--text)}.tm-pop .tm-bar{border-top:.2em solid var(--text)}
  .tm-gallery .tm-cover{border-radius:50%}.tm-gallery .tm-item{text-align:center}.tm-gallery .tm-item .tm-cover{box-shadow:0 .5em 1.400em rgb(0 0 0/.3)}.tm-gallery h4{font-weight:400}.tm-gallery .tm-find{border-radius:3em}
  @media (max-width:1050px){.tm.one{grid-template-columns:64px minmax(0,1fr)}.tm:not(.one) .tm-body{padding-left:24px}.tm-nav .on span{display:none}.tm-body{padding-right:24px}.tm-grid{gap:40px 28px}}
  @media (max-width:900px){.tm-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (max-width:600px){.tm-grid{grid-template-columns:minmax(0,1fr)}}`;

  // The wheel on the left: a circle for each theme. The current one is big and has its name, the others get smaller and blur out.
  const dots = new Map(), GAP = 34;
  function wheel() {
    const n = root.querySelector(".tm-nav"), at = items.findIndex((t) => t.key === cur), side = Math.min(8, Math.floor((n.clientHeight / 2 - 24) / GAP)), keep = new Set();
    for (let i = Math.max(0, at - side); at >= 0 && i <= Math.min(items.length - 1, at + side); i++) {
      const t = items[i], d = i - at, far = Math.abs(d); let b = dots.get(t.key);
      keep.add(t.key);
      if (!b) { dots.set(t.key, b = h("button", { type: "button", title: t.name, ariaLabel: t.name, onclick: () => show(t.key) }, h("i", { style: `background:linear-gradient(135deg,#${t.look.main} 50%,#${t.look.button} 51%)` }), h("span", {}, t.name))); n.append(b); }
      b.classList.toggle("on", !d); b.tabIndex = d ? -1 : 0; d ? b.removeAttribute("aria-current") : b.setAttribute("aria-current", "true");
      b.style.transform = `translateY(${d * GAP + Math.sign(d) * 8}px)`;
      b.style.setProperty("--s", d ? 0.64 - far * 0.03 : 1); b.style.setProperty("--o", d ? Math.max(0.08, 0.95 - far * 0.11) : 1); b.style.setProperty("--b", `${d ? Math.max(0, far - 1) * 0.35 : 0}px`);
    }
    for (const [k, b] of dots) if (!keep.has(k)) { b.remove(); dots.delete(k); }
  }
  function step(e) {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], t = by && items[items.findIndex((x) => x.key === cur) + by];
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    if (t) { show(t.key); dots.get(t.key)?.focus({ preventScroll: true }); }
  }
  const blank = (t) => h("div", { className: "tm-pic", style: `--main:#${t.look.main}` });
  const small = (t) => h("article", { className: "tm-card", "data-at": t.key }, h("button", { type: "button", className: "tm-see", ariaLabel: `See ${t.name}`, onclick: () => show(t.key) }, blank(t)), h("div", { className: "sm-row" }, h("h3", { title: t.name }, t.name), installButton(t)));
  const big = (t) => h("article", { className: "tm-big", "data-at": t.key }, h("div", { className: "sm-row" },
    h("div", {}, h("h3", {}, t.name), h("p", {}, t.about, t.by && t.by !== "Spicetube" && ` By ${t.by}. `, t.repo && h("a", { href: t.repo, target: "_blank", rel: "noopener" }, "Source"))), installButton(t)), h("div", { className: "tm-fit" }, blank(t)));

  function mark(key) {
    cur = open = key;
    wheel();
  }
  // Large view, starting at one theme. The ones before and after it are above and below.
  function show(key) {
    const jump = !root.querySelector(".tm-big");
    open = key;
    if (jump) list();
    mark(key);
    [...root.querySelectorAll("[data-at]")].find((e) => e.dataset.at === key)?.scrollIntoView({ behavior: "instant", block: "start" });
  }
  // Only what is below the title and the search box, so typing there isn't interrupted
  function list() {
    const page = root.querySelector(".tm-list-of"), head = root.querySelector(".tm-head"), typing = document.activeElement?.closest(".tm-head input");
    items = shown();
    if (open && !items.some((t) => t.key === open)) open = items[0]?.key || "";
    cur = open;
    watch?.disconnect(); near?.disconnect();
    near = new IntersectionObserver((found) => { for (const f of found) if (f.isIntersecting) { near.unobserve(f.target); f.target.querySelector(".tm-pic").replaceWith(picture(byKey.get(f.target.dataset.at))); } }, { root, rootMargin: "900px 0px" }); // hundreds of pictures: only draw the ones close by
    head.replaceChildren(...[open && h("button", { className: "sm-btn", onclick: () => { open = ""; list(); root.scrollTop = 0; } }, "← All themes"), h("h1", {}, "Themes"), head.querySelector("input"),
      h("div", { className: "sm-tabs" }, Object.entries(FILTERS).map(([k, [name, test]]) => h("button", { className: k === filter ? "on" : "", ariaPressed: String(k === filter), onclick: () => { filter = k; list(); if (open) show(open); else root.scrollTop = 0; } }, `${name} (${all.filter(test).length})`))), note && h("small", { className: "tm-note" }, note)].filter(Boolean));
    if (typing) head.querySelector("input").focus(); // moving it took the focus away
    root.querySelector(".tm").classList.toggle("one", !!open); // the wheel is only there next to a large theme
    page.className = open ? "tm-list-of" : "tm-list-of tm-grid";
    page.replaceChildren(...(items.length ? open ? items.map(big) : grouped() : [h("p", {}, "No theme matches. Try another word, such as “blue” or “light”.")]));
    page.querySelectorAll("[data-key]").forEach((b) => label(b, byKey.get(b.dataset.key)));
    size();
    // The theme that crosses a line in the upper part of the page is the one being looked at
    watch = new IntersectionObserver((found) => { const f = found.find((x) => x.isIntersecting); if (f) mark(f.target.dataset.at); }, { root, rootMargin: "-35% 0px -64% 0px" });
    page.querySelectorAll("[data-at]").forEach((e) => { if (open) watch.observe(e); near.observe(e); });
  }
  // A large theme fills the page, and lets the name of the next one show
  function size() {
    if (!root?.isConnected) return;
    const top = root.querySelector(".tm-head")?.offsetHeight || 0;
    root.style.setProperty("--tm-top", `${top}px`);
    root.style.setProperty("--tm-h", `${Math.max(340, root.clientHeight - top - 64)}px`);
    const n = root.querySelector(".tm-nav"); if (!n) return;
    n.style.height = `${root.clientHeight}px`;
    wheel();
  }

  S.CustomApp.register({ id: "themes", name: "Themes", icon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 3a9 9 0 1 0 0 18 1.600 1.600 0 0 0 1.200-2.700 1.600 1.600 0 0 1 1.200-2.700H16.500A4.500 4.500 0 0 0 21 11.100C21 6.600 17 3 12 3zM6.800 12.500a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800zm2.700-4a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800zm5 0a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800zm2.700 4a1.400 1.400 0 1 1 0-2.800 1.400 1.400 0 0 1 0 2.800z"/></svg>', async render(el) {
    M.style();
    if (!document.getElementById("spicetube-themes")) document.head.append(h("style", { id: "spicetube-themes" }, CSS));
    root = el; open = query = cur = ""; filter = "all"; note = "Loading more themes from GitHub…"; dots.clear();
    el.append(h("div", { className: "sm" }, "Loading…"));
    if (!(state = await M.act("state")) || root !== el) return;
    collect();
    el.replaceChildren(h("div", { className: "tm" }, h("nav", { className: "tm-nav", ariaLabel: "Themes", onkeydown: step }), h("div", { className: "tm-body" },
      h("div", { className: "tm-head" }, h("input", { type: "search", placeholder: "Search themes", ariaLabel: "Search themes", onkeydown: (e) => e.stopPropagation(), oninput: (e) => { query = e.target.value; open = ""; list(); root.scrollTop = 0; } })),
      h("div", { className: "tm-list-of" }))));
    list();
    new ResizeObserver(size).observe(el);
    // What other people made comes from GitHub, and is added when it arrives. New store items too.
    const [shared, news] = await Promise.all([S._call("community").catch(() => null), S._call("catalog").catch(() => null)]);
    if (root !== el || !el.isConnected) return;
    comm = shared;
    note = !shared || shared.offline ? "Couldn't reach GitHub, so only part of the list is shown." : "";
    if (news?.changed) state = (await M.act("state")) || state;
    const at = el.scrollTop, looking = open;
    collect(); list();
    if (looking) show(looking); else el.scrollTop = at;
  } });
})();
