// Reads the header and the color schemes of an item. Shared by sw.js and the `spicetube` command.
function parseMeta(code, file) {
  const get = (k) => code.slice(0, 3000).match(new RegExp(`^\\s*(?://|;|/?\\*+)\\s*${k}:\\s*(.+?)\\s*(?:\\*/)?$`, "mi"))?.[1];
  return { name: get("NAME") || file.replace(/\.\w+$/, ""), description: get("DESCRIPTION") || "", author: get("AUTHOR") || "", type: get("TYPE") };
}

// Same color.ini format as Spicetify: [scheme] sections of key = RRGGBB
function parseIni(text) {
  const schemes = {};
  let cur;
  for (const line of text.split(/\r?\n/)) {
    const sec = line.match(/^\s*\[(.+?)\]/);
    if (sec) { cur = schemes[sec[1]] = {}; continue; }
    const kv = line.match(/^\s*([\w-]+)\s*=\s*#?([0-9a-f]{6}|[0-9a-f]{3})\b/i);
    if (kv && cur) cur[kv[1].replace("_", "-")] = kv[2].length === 3 ? kv[2].replace(/./g, "$&$&") : kv[2];
  }
  for (const [k, v] of Object.entries(schemes)) if (!Object.keys(v).length) delete schemes[k];
  return schemes;
}
// A .css file whose header says "TYPE: theme" is a full theme. Its color schemes, if any, sit in a comment, in color.ini format.
const cssSchemes = (code) => parseIni((code.match(/\/\*[\s\S]*?\*\//g) || []).join("\n"));

