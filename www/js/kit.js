// Builds a ready .claude folder (agents, skills, commands, rules) as a zip.
import { get, files } from "./library.js";
export const PRESETS = [
  { name: "Starter", d: "Plan, test, review. Good for every project.", ids: ["agent:planner", "agent:code-reviewer", "agent:security-reviewer", "agent:build-error-resolver", "agent:tdd-guide", "skill:tdd-workflow", "skill:verification-loop", "command:plan", "command:code-review", "rules:common"] },
  { name: "Android app", d: "Kotlin and Java phone apps.", ids: ["agent:planner", "agent:code-reviewer", "agent:security-reviewer", "agent:kotlin-reviewer", "agent:kotlin-build-resolver", "agent:java-reviewer", "skill:android-clean-architecture", "skill:kotlin-patterns", "command:gradle-build", "command:kotlin-review", "rules:common", "rules:kotlin"] },
  { name: "Web app", d: "Websites and dashboards.", ids: ["agent:planner", "agent:code-reviewer", "agent:security-reviewer", "agent:typescript-reviewer", "agent:e2e-runner", "skill:frontend-patterns", "skill:accessibility", "skill:e2e-testing", "skill:api-design", "rules:common", "rules:typescript", "rules:web"] },
  { name: "Medical app", d: "Clinic, NCD and prescription apps.", ids: ["agent:planner", "agent:code-reviewer", "agent:security-reviewer", "agent:healthcare-reviewer", "skill:healthcare-emr-patterns", "skill:healthcare-cdss-patterns", "skill:healthcare-phi-compliance", "skill:healthcare-eval-harness", "rules:common"] },
  { name: "Python and trading", d: "Data, market and AI tools in Python.", ids: ["agent:planner", "agent:python-reviewer", "agent:security-reviewer", "agent:pytorch-build-resolver", "skill:python-patterns", "skill:python-testing", "skill:llm-trading-agent-security", "skill:deep-research", "rules:common", "rules:python"] },
  { name: "Business and content", d: "Pitch, research, articles and marketing.", ids: ["agent:marketing-agent", "agent:seo-specialist", "skill:investor-materials", "skill:investor-outreach", "skill:market-research", "skill:article-writing", "skill:brand-voice", "skill:content-engine", "command:marketing-campaign"] },
];
/** Agents that the chosen commands and skills call on but that are not chosen yet. */
export function missing(ids) {
  const m = new Set();
  for (const id of ids) for (const a of (get(id) || {}).u || []) if (!ids.includes("agent:" + a)) m.add("agent:" + a);
  return [...m];
}
const DIR = { agent: () => "agents/", command: () => "commands/", skill: (n) => `skills/${n}/`, rules: (n) => `rules/ecc/${n}/` };
export async function kitFiles(ids, license) {
  const out = {};
  for (const id of ids) { const it = get(id); if (!it) continue; const f = await files(id); for (const [n, t] of Object.entries(f)) out[".claude/" + DIR[it.t](it.n) + n] = t; }
  const list = ids.map(get).filter(Boolean);
  out["READ ME FIRST.txt"] = [
    "SRK ECC KIT", "", "FOR ALL PROJECTS (Windows 11)", "  1. Right-click the zip > Extract All.", "  2. Double-click Install-Kit.bat.", "  3. Close and open Claude Code again.", "",
    "FOR ONE PROJECT ONLY", "  Copy the .claude folder into the project folder.", "",
    "USING IT", "  Agents:    \"Use the planner agent to plan ...\"", "  Skills:    Claude picks them up when they fit, or ask by name.", "  Commands:  type / and the command name.", "",
    "INSIDE", ...list.map((i) => `  ${i.t}: ${i.n}` + (i.lic ? `   (licence ${i.lic})` : "")), "",
    "Agents, skills, commands and rules come from ECC by Affaan Mustafa and contributors,", "https://github.com/affaan-m/ECC (MIT unless marked). See LICENSE-ECC.txt.", "Packed by SRK ECC, ShazVerse Technologies.", ""].join("\r\n");
  // Existing files with the same name are kept as .bak copies, never lost.
  out["Install-Kit.bat"] = ["@echo off", "setlocal", "title SRK ECC Kit", "set \"SRC=%~dp0.claude\"", "set \"DST=%USERPROFILE%\\.claude\"",
    "if not exist \"%SRC%\\\" (echo Please choose Extract All on the zip first, then run this again. & pause & exit /b 1)",
    "echo This adds the kit to %DST%", "echo Files with the same name are backed up first.", "pause",
    "powershell -NoProfile -ExecutionPolicy Bypass -Command \"$ErrorActionPreference='Stop'; $s=$env:SRC; $d=$env:DST; $b=Join-Path $d ('backup-srk-ecc-'+(Get-Date -Format yyyyMMdd-HHmmss)); Get-ChildItem -LiteralPath $s -Recurse -File -Force | ForEach-Object { $r=$_.FullName.Substring($s.Length+1); $t=Join-Path $d $r; if (Test-Path -LiteralPath $t) { $k=Join-Path $b $r; New-Item -ItemType Directory -Force (Split-Path $k) | Out-Null; Copy-Item -LiteralPath $t $k }; New-Item -ItemType Directory -Force (Split-Path $t) | Out-Null; Copy-Item -LiteralPath $_.FullName $t -Force }\"",
    "if errorlevel 1 (echo Something went wrong. Nothing else was changed. & pause & exit /b 1)", "echo Done. Close and open Claude Code again.", "pause", ""].join("\r\n");
  out["LICENSE-ECC.txt"] = license;
  return out;
}
const TBL = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc(u) { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = TBL[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** Plain zip (stored, UTF-8 names). */
export function zip(map) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const d = new Date(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of Object.entries(map)) {
    const n = enc.encode(name), b = typeof text === "string" ? enc.encode(text) : text, c = crc(b);
    const common = (v, p) => { v.setUint16(p, 20, true); v.setUint16(p + 2, 0x800, true); v.setUint16(p + 4, 0, true); v.setUint16(p + 6, tm, true); v.setUint16(p + 8, dt, true); v.setUint32(p + 10, c, true); v.setUint32(p + 14, b.length, true); v.setUint32(p + 18, b.length, true); v.setUint16(p + 22, n.length, true); };
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); common(h, 4);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); common(e, 6); e.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, b); cen.push(new Uint8Array(e.buffer), n); off += 30 + n.length + b.length;
  }
  const count = cen.length / 2, size = cen.reduce((s, x) => s + x.length, 0), z = new DataView(new ArrayBuffer(22));
  z.setUint32(0, 0x06054b50, true); z.setUint16(8, count, true); z.setUint16(10, count, true); z.setUint32(12, size, true); z.setUint32(16, off, true);
  const all = [...parts, ...cen, new Uint8Array(z.buffer)], out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
