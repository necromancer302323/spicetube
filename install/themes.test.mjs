// node install/themes.test.mjs: every color scheme in store/ has all its colors, and text that can be read.
import fs from "node:fs";
import assert from "node:assert";
const dir = new URL("../store/", import.meta.url), { parseIni, cssSchemes } = new Function(`${fs.readFileSync(new URL("../extension/parse.js", import.meta.url), "utf8")};return{parseIni,cssSchemes}`)();
const light = (c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).reduce((s, v, i) => s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => x === "palettes.ini" || /^theme.*\.css$/.test(x))) {
  const code = fs.readFileSync(new URL(f, dir), "utf8"), schemes = f.endsWith(".ini") ? parseIni(code) : cssSchemes(code);
  if (f === "palettes.ini") assert(code.includes(`: ${Object.keys(schemes).length} color schemes`), "the count in the description is wrong");
  for (const [name, c] of Object.entries(schemes)) {
    for (const k of ["text", "subtext", "main", "sidebar", "player", "card", "button", "button-active", "tab-active", "notification"]) assert.match(c[k] || "", /^[0-9a-f]{6}$/i, `${f} ${name}: ${k}`);
    for (const [a, b, least] of [["text", "main", 4.5], ["text", "sidebar", 4.5], ["text", "card", 4.5], ["subtext", "main", 4], ["button", "main", 2.5]]) assert(contrast(c[a], c[b]) >= least, `${f} ${name}: ${a} on ${b} is ${contrast(c[a], c[b]).toFixed(1)}`);
    n++;
  }
}
console.log(`PASS ${n} color schemes`);
