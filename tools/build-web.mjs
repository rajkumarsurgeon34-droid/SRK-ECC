// One-file web version: node tools/build-web.mjs  ->  dist-web/SRK-ECC-Web.html
import fs from "node:fs"; import path from "node:path"; import { build } from "esbuild";
const R = path.join(import.meta.dirname, ".."), W = path.join(R, "www"), rd = (p) => fs.readFileSync(path.join(W, p), "utf8");
const js = (await build({ entryPoints: [path.join(W, "js/app.js")], bundle: true, format: "iife", minify: true, write: false })).outputFiles[0].text;
const index = JSON.parse(rd("data/index.json")), items = {};
for (const i of index.items) items[i.id] = JSON.parse(rd("data/items/" + i.id.replace(":", "-") + ".json"));
const data = JSON.stringify({ index, items, license: rd("data/LICENSE-ECC.txt") }).replace(/</g, "\\u003c");
const safe = (s) => s.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const icon = "data:image/png;base64," + fs.readFileSync(path.join(W, "icon.png")).toString("base64");
let h = rd("index.html");
const sub = (a, b) => { if (!h.includes(a)) throw new Error("missing " + a); h = h.split(a).join(b); };
h = h.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, "");
sub('<link rel="stylesheet" href="css/app.css">', `<style>${rd("css/app.css")}</style>`); sub('"icon.png"', `"${icon}"`);
sub('<script src="vendor/docx.iife.js"></script>', `<script>${safe(rd("vendor/docx.iife.js"))}</script>\n<script>window.__SRKDATA=${data}</script>`);
sub('<script type="module" src="js/app.js"></script>', `<script>${safe(js)}</script>`);
fs.mkdirSync(path.join(R, "dist-web"), { recursive: true }); fs.writeFileSync(path.join(R, "dist-web/SRK-ECC-Web.html"), h);
console.log("SRK-ECC-Web.html", (h.length / 1e6).toFixed(1), "MB");
