// The ECC library: index, item files, plain-language search.
let IDX = null; const cache = new Map();
const embedded = () => (typeof window !== "undefined" && window.__SRKDATA) || null;
export async function loadIndex() {
  if (IDX) return IDX;
  const e = embedded();
  setIndex(e ? e.index : await (await fetch("data/index.json")).json());
  return IDX;
}
export function setIndex(d) {
  IDX = d; IDX.by = new Map(d.items.map((i) => [i.id, i]));
  const df = new Map();
  for (const i of d.items) {
    i.w = new Set([...words(i.n), ...words(i.d)]); i.nw = new Set(words(i.n));
    for (const w of i.w) df.set(w, (df.get(w) || 0) + 1);
  }
  IDX.idf = (w) => Math.log(1 + d.items.length / (1 + (df.get(w) || 0)));
}
export const get = (id) => IDX.by.get(id);
export const all = () => IDX.items;
export async function files(id) {
  const e = embedded(); if (e) return e.items[id];
  if (!cache.has(id)) {
    const r = await fetch("data/items/" + id.replace(":", "-") + ".json");
    if (!r.ok) throw new Error("Could not open " + id);
    cache.set(id, await r.json());
  }
  return cache.get(id);
}
export const mainFile = (it, f) => (it.t === "skill" ? "SKILL.md" : it.t === "rules" ? Object.keys(f)[0] : it.n + ".md");
export const stripFront = (t) => String(t).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
export const nice = (n) => n.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()).replace(/\b(tdd|emr|cdss|phi|hipaa|seo|api|mcp|llm|ui|qa|ai|ml|mle|e2e|sql|rag|php|pr|prd|prp|gan|ecc|ios|x402|owasp|dns|vpn|vlan|bgp|a11y)\b/gi, (w) => (w.toLowerCase() === "ios" ? "iOS" : w.toUpperCase()));

const STOP = new Set("between option options two help one good best a an and are as at be by can do for from get give has have how i in is it like make me my need of on or our please so some that the them this to use using want was we what when which will with you your user app apps code work task".split(" "));
const SYN = { bug: ["fix", "error", "defect"], crash: ["error", "fix", "build"], error: ["fix", "resolver", "failure"], broken: ["fix", "error"], check: ["review"], hospital: ["healthcare", "emr"], patient: ["healthcare", "phi"], doctor: ["healthcare", "clinical"], clinic: ["healthcare", "emr"], medical: ["healthcare", "clinical"], medicine: ["healthcare"], prescription: ["healthcare", "emr"], apk: ["android", "kotlin"], phone: ["android", "mobile"], website: ["frontend", "web", "seo"], site: ["frontend", "web"], google: ["seo"], hack: ["security"], hacked: ["security"], safe: ["security"], password: ["security"], key: ["secrets", "security"], slow: ["performance"], fast: ["performance"], speed: ["performance"], pitch: ["investor"], deck: ["slides", "investor"], presentation: ["slides"], ppt: ["slides"], trading: ["trading", "llm-trading"], stock: ["trading", "market"], ads: ["marketing"], sell: ["marketing", "outreach"], customers: ["marketing", "customer"], video: ["video", "remotion"], idea: ["product", "plan"], plan: ["planning", "planner"], write: ["writing", "article"], blog: ["article", "content"], research: ["research", "literature"], paper: ["literature", "pubmed"], thesis: ["literature", "pubmed"], decide: ["council", "decisions"], decision: ["council", "decisions"], choose: ["council"], login: ["security", "auth"], database: ["postgres", "database"], sql: ["postgres", "database"] };
export function words(s) { return String(s).toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem); }
function stem(w) { return w.length > 5 ? w.replace(/(ings?|ers?|ed|es|s)$/, "") : w.replace(/([^s])s$/, "$1"); }
const SYNS = Object.fromEntries(Object.entries(SYN).map(([k, v]) => [stem(k), v.flatMap(words)]));

/** Rank the library against what somebody typed. */
export function search(q, { type = "", cat = "", ids = null } = {}) {
  let list = IDX.items.filter((i) => (!type || i.t === type) && (!cat || i.c === cat) && (!ids || ids.includes(i.id)));
  const raw = String(q || "").trim().toLowerCase();
  if (!raw) return list;
  const terms = new Map();
  for (const w of words(raw)) { terms.set(w, 1); for (const s of SYNS[w] || []) if (!terms.has(s)) terms.set(s, 0.8); }
  const slug = raw.replace(/^\//, "").replace(/\s+/g, "-");
  const out = [];
  for (const i of list) {
    let s = i.n === slug ? 100 : i.n.startsWith(slug) ? 20 : i.n.includes(slug) ? 10 : 0;
    for (const [w, k] of terms) {
      if (i.nw.has(w)) s += 3 * k * IDX.idf(w); else if (i.w.has(w)) s += k * IDX.idf(w);
      else if (w.length > 3 && i.n.includes(w)) s += 1.5 * k * IDX.idf(w);
    }
    if (s > 0) out.push([s, i]);
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].n.localeCompare(b[1].n)).map((x) => x[1]);
}
