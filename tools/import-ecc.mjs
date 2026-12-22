// Turns a clone of github.com/affaan-m/ECC into the offline library used by SRK ECC.
//   node tools/import-ecc.mjs /path/to/ecc
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const SRC = path.resolve(process.argv[2] || "../ecc");
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "www", "data");
const SKIP = new Set(["skill:osint-investigation"]); // share-alike licence, and it is about looking people up
const TEXT = /\.(md|py|json|sh|mjs|yaml|yml|txt|setting|js|sql|tsx|ts|lua|toml|jsonl|css|edl|swift)$|(^|\/)[^.]+$/i;

function front(t) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(t); if (!m) return { fm: {}, body: t };
  const fm = {}, L = m[1].split(/\r?\n/);
  for (let i = 0; i < L.length; i++) {
    const k = /^(\s*)([\w-]+):\s*(.*)$/.exec(L[i]); if (!k) continue;
    let v = k[3].trim();
    if (/^[>|][-+]?$/.test(v)) { v = ""; while (i + 1 < L.length && /^\s+\S/.test(L[i + 1])) v += (v ? " " : "") + L[++i].trim(); }
    else while (!k[1] && v && i + 1 < L.length && /^\s+[^\s-]/.test(L[i + 1]) && !/^\s+[\w-]+:\s/.test(L[i + 1])) v += " " + L[++i].trim();
    if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch { v = v.slice(1, -1); } } else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
    if (!(k[2] in fm)) fm[k[2]] = v;
  }
  return { fm, body: t.slice(m[0].length) };
}
const CATS = [
  ["Medical", /healthcare|hipaa|\bphi\b|pubmed|gget|clinical/],
  ["Business", /investor|marketing|seo|lead-|carrier|customs|energy-proc|inventory|logistics|production-sched|quality-nonconf|returns-|finance|billing|market-research|competitive|brand|outreach|agreement|counterparty|\besign|visa|ito-|prediction|jira|epic|setup-pm|product-|connections|email|customer|social-graph|messages|google-workspace|unified-notif/],
  ["Writing & media", /article|content-engine|crosspost|video|slides|manim|remotion|social-pub|x-api|fal-ai|openclaw-persona|nutrient|taste|blender|story|presentation/],
  ["Security", /secur|owasp|safety|guard|sanitiz|defi|evm|keccak|bounty|token-dec/],
  ["Networking & homelab", /homelab|network|cisco|netmiko|wireguard|vlan|pihole/],
  ["Mobile apps", /android|kotlin|swift|flutter|dart|ios|react-native|compose-multi|harmony|foundation-models|liquid-glass|arkts/],
  ["Testing", /test|tdd|e2e|qa|verification|coverage|canary|regression|eval|benchmark/],
  ["AI & machine learning", /pytorch|mle|ml-|llm|rag|recsys|prompt|agent|gan-|openai|deepseek|council|mcp|token|context|loop|instinct|learn|skill|harness|claude|codex|memory|model|multi-|santa|nlp|\becc|orchestr|team|hook/],
  ["Data & databases", /postgres|mysql|database|clickhouse|redis|prisma|jpa|mybatis|data-|scraper|metric|exposed/],
  ["Web & design", /react|vue|angular|nuxt|next|vite|frontend|design|a11y|access|motion|ui-|web|css|interfaces|i18n|dashboard|typescript|canvas/],
  ["Servers & cloud", /docker|kubernetes|terraform|deploy|uncloud|devfleet|pm2|terminal|github|git-|backend|api|laravel|django|fastapi|spring|rails|nestjs|quarkus|flox|server|latency/],
  ["Programming languages", /python|golang|^go-|java|rust|cpp|csharp|dotnet|fsharp|ruby|perl|php|bun|node|tinystruct|gdscript|godot|gradle/],
  ["Research", /research|search|scientific|docs-lookup|documentation-lookup|openalex|uspto/],
];
const cat = (n) => { for (const [c, r] of CATS) if (r.test(n)) return c; return "Planning & review"; };
const items = [], bodies = {};
function add(t, n, d, files, extra = {}) {
  const id = t + ":" + n; if (SKIP.has(id)) return;
  items.push({ id, t, n, d: (d || "").replace(/\s+/g, " ").trim(), c: cat(n), ...extra });
  bodies[id] = files;
}
const read = (p) => fs.readFileSync(p, "utf8");
const md = (d) => fs.readdirSync(path.join(SRC, d)).filter((f) => f.endsWith(".md") && f !== "README.md").sort();
function walk(d, base = d, out = {}) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else if (e.isFile() && TEXT.test(path.relative(base, p))) out[path.relative(base, p).split(path.sep).join("/")] = read(p);
  }
  return out;
}
for (const f of md("agents")) { const s = read(path.join(SRC, "agents", f)); add("agent", f.slice(0, -3), front(s).fm.description, { [f]: s }); }
for (const e of fs.readdirSync(path.join(SRC, "skills")).sort()) {
  const p = path.join(SRC, "skills", e); if (!fs.existsSync(path.join(p, "SKILL.md"))) continue;
  const files = walk(p), { fm } = front(files["SKILL.md"]), x = {};
  if (fm.license && fm.license !== "MIT") x.lic = fm.license;
  if (fm.origin && !/^ECC/.test(fm.origin)) x.by = fm.origin;
  add("skill", e, fm.description, files, x);
}
for (const f of md("commands")) { const s = read(path.join(SRC, "commands", f)); add("command", f.slice(0, -3), front(s).fm.description, { [f]: s }); }
for (const e of fs.readdirSync(path.join(SRC, "rules"), { withFileTypes: true })) if (e.isDirectory())
  add("rules", e.name, e.name === "common" ? "Always-on standards for any project: coding style, testing, security, git, performance." : `Coding standards for ${e.name}: style, testing, security, patterns. Use with the common rules.`, walk(path.join(SRC, "rules", e.name)));
// which agents a command / skill calls on, so a kit is never missing a part
const agents = items.filter((i) => i.t === "agent").map((i) => i.n);
for (const it of items) {
  if (it.t !== "command" && it.t !== "skill") continue;
  const s = Object.values(bodies[it.id]).join("\n");
  const u = agents.filter((a) => a.includes("-") && new RegExp("(?<![\\w-])" + a + "(?![\\w-])").test(s) && a !== it.n);
  if (u.length && u.length <= 8) it.u = u;
}
fs.rmSync(path.join(OUT, "items"), { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, "items"), { recursive: true });
for (const [id, files] of Object.entries(bodies)) fs.writeFileSync(path.join(OUT, "items", id.replace(":", "-") + ".json"), JSON.stringify(files));
const ver = JSON.parse(read(path.join(SRC, "package.json"))).version;
const counts = {}; items.forEach((i) => (counts[i.t] = (counts[i.t] || 0) + 1));
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify({ version: ver, counts, items }));
console.log(ver, counts); const c = {}; items.forEach((i) => (c[i.c] ||= []).push(i.t[0] + ":" + i.n));
if (process.argv.includes("-v")) for (const k in c) console.log("\n" + k, c[k].length, c[k].join(" "));
const bad = items.filter((i) => !i.d); if (bad.length) console.log("no description:", bad.map((i) => i.id));
