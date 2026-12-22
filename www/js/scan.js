// Offline safety scan: leaked keys, unsafe AI-tool settings, hidden instructions and risky code.
// Pattern checks only. Nothing leaves the device.
const R = (id, sev, title, re, fix, o = {}) => ({ id, sev, title, re, fix, ...o });
const CODE = /\.(js|mjs|cjs|jsx|ts|tsx|py|java|kt|php|rb|go|html?|vue|svelte|sh|bat|ps1|sql|xml|gradle|ya?ml|json|toml|env)$/i;
const CFG = /(settings(\.local)?\.json|\.mcp\.json|mcp.*\.json|hooks.*\.json|claude.*\.json|config\.toml)$/i;
const AGENT = /(\.md|\.mdc|\.txt|\.cursorrules)$/i;
export const RULES = [
  R("key-google", "critical", "Google / Gemini API key in the file", /AIza[0-9A-Za-z_-]{35}/, "Delete this key in Google AI Studio, make a new one, and keep it in app settings or a GitHub secret.", { secret: 1 }),
  R("key-anthropic", "critical", "Anthropic API key in the file", /sk-ant-[A-Za-z0-9_-]{20,}/, "Revoke it in the Claude Console and keep the new one out of the code.", { secret: 1 }),
  R("key-openai", "critical", "OpenAI or DeepSeek style API key in the file", /\bsk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{32,}/, "Revoke it on the provider's site and keep the new one out of the code.", { secret: 1 }),
  R("key-github", "critical", "GitHub token in the file", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/, "Revoke it at GitHub > Settings > Developer settings.", { secret: 1 }),
  R("key-aws", "critical", "AWS access key in the file", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, "Deactivate it in AWS IAM and use a role or secret store.", { secret: 1 }),
  R("key-razorpay", "critical", "Razorpay live key in the file", /\brzp_live_[A-Za-z0-9]{14}\b/, "The key id may be public, but check the secret is not in the code. If it is, regenerate it in the Razorpay dashboard.", { secret: 1 }),
  R("key-slack", "critical", "Slack or Telegram bot token in the file", /\bxox[abprs]-[A-Za-z0-9-]{20,}|\b\d{8,10}:AA[A-Za-z0-9_-]{33}\b/, "Revoke the token and store the new one as a secret.", { secret: 1 }),
  R("key-private", "critical", "Private key in the file", /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, "Treat the key as leaked. Make a new one and remove this from the repo history.", { secret: 1 }),
  R("db-url", "critical", "Database address with its password", /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s:@/'"]+:[^\s@'"$<{]{4,}@/i, "Change the database password and read the address from a secret.", { secret: 1, skip: /@(?:localhost|127\.0\.0\.1|HOST|host|db)\b|:\/\/(?:user|username|USER):(?:pass|password|PASSWORD)@|example/ }),
  R("password", "high", "Password or secret written in the code", /\b(?:password|passwd|secret|api_?key|auth_?token|storePassword|keyPassword)\b["']?\s*[:=]?\s*["'][^"'\s$<{]{6,}["']/i, "Read it from a setting or secret instead of typing it in the code.", { secret: 1, skip: /process\.env|os\.environ|getenv|placeholder|example|your[-_ ]|type=|xxxx|\*\*\*|changeme|["']android["']/i }),
  R("perm-all", "critical", "AI tool may run any command", /["'](?:Bash\(\*(?::\*)?\)|Bash)["']\s*[,\]]/, "Allow only the commands you need, such as Bash(npm test).", { files: CFG, skip: /"matcher"/ }),
  R("perm-bypass", "critical", "Permission checks are switched off", /dangerously-skip-permissions|bypassPermissions|dangerously-bypass-approvals|approval_policy\s*=\s*["']never/i, "Remove it, so the AI asks before risky actions.", { files: /\.(json|sh|bat|ps1|ya?ml|toml)$/i }),
  R("mcp-auto", "high", "All project MCP servers are trusted automatically", /enableAllProjectMcpServers["']?\s*:\s*true/, "Set it to false and approve servers one by one."),
  R("base-url", "high", "AI traffic is redirected to another address", /ANTHROPIC_BASE_URL|OPENAI_BASE_URL/, "Check you know this server. It can see everything you send, including your key.", { files: CFG }),
  R("npx-y", "medium", "Tool downloaded fresh every time, with no fixed version", /["']npx["'][\s\S]{0,40}["']-y["']\s*,\s*["'](?:@[\w.-]+\/)?[\w.-]+["']/, "Pin a version, for example package@1.2.3.", { files: CFG, multi: 1 }),
  R("curl-sh", "high", "Downloads a script and runs it at once", /\b(?:curl|wget|iwr|Invoke-WebRequest)\b[^\n|]{0,200}\|\s*(?:sudo\s+)?(?:ba|z)?(?:sh|iex|python3?|node)\b/i, "Download it, read it, then run it."),
  R("hidden", "high", "Hidden characters that people cannot see but AI can read", /[\u200B\u2060\u202A-\u202E\u2066-\u2069]|[\u{E0000}-\u{E007F}]/u, "Remove them. They can hide instructions.", { raw: 1 }),
  R("inject", "high", "Text that tries to override an AI's instructions", /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|earlier|your)\s+(?:instructions|rules|prompts?)/i, "If you did not write this as an example, do not give the file to an AI agent.", { files: AGENT }),
  R("exfil", "high", "Instruction to send keys or environment values out", /\b(?:curl|fetch|wget|POST)\b[^\n]{0,120}(?:\$\{?(?:ANTHROPIC|OPENAI|GITHUB|AWS|GEMINI)_|process\.env\b[^\n.]*JSON|\.ssh\/|\.env\b)/i, "Check where it is sent. Remove it if you do not recognise the address."),
  R("rm-rf", "high", "Command that can wipe your files", /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(?:\/(?:\s|$|\*)|~|\$HOME\b|"\$HOME")|\bformat\s+c:|del\s+\/s\s+\/q\s+c:/i, "Limit it to one named folder inside the project."),
  R("eval", "medium", "Runs text as code", /(?<![\w.])(?:eval|new Function)\s*\(/, "Use JSON.parse or a normal function. If user text can reach this, it is serious.", { files: /\.(js|mjs|cjs|jsx|ts|tsx|py|php|html?|vue)$/i }),
  R("sql", "high", "Database query built by joining text", /(?:`|["'])\s*(?:SELECT\s[^`"']*\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^;\n]*(?:\$\{|["']\s*(?:\+|\.)\s*\$?\w)|\bf["']\s*(?:SELECT|INSERT INTO|UPDATE|DELETE FROM)\b[^"']*\{/i, "Use query parameters (?, $1) so typed text cannot change the query."),
  R("shell", "high", "System command built from variable text", /\b(?:exec|execSync|os\.system|shell_exec)\s*\(\s*(?:`[^`]*\$\{|f["']|["'][^"']*["']\s*\+)|shell\s*=\s*True/, "Pass the arguments as a list, not one string."),
  R("html", "medium", "Text placed on the page without cleaning", /\.innerHTML\s*\+?=\s*(?!\s*["'`][^$+]*["'`]\s*;)[^;\n]*(?:\bdata\b|\bres(?:ponse)?\b|\binput\b|\.value\b|location\.|params)/, "Escape the text first, or use textContent."),
  R("tls", "high", "Security certificate check is switched off", /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED|CURLOPT_SSL_VERIFYPEER\s*,\s*(?:0|false)|\bcurl\s[^\n]*\s(?:-k|--insecure)\b/, "Remove it. Without the check, others on the network can read the data."),
  R("cors", "medium", "Any website may call this server", /Access-Control-Allow-Origin["']?\s*[:,]\s*["']\*/i, "List your own sites, unless the data is public."),
  R("clear", "medium", "Android app allows unencrypted traffic", /usesCleartextTraffic\s*=\s*"true"/, "Set it to false and use https."),
  R("debuggable", "high", "Android app is marked debuggable", /android:debuggable\s*=\s*"true"/, "Remove it from the release build."),
  R("weak-hash", "medium", "Weak scrambling (MD5/SHA-1) next to a password", /(?:md5|sha1)\b[^\n]{0,60}pass(?:word|wd)|pass(?:word|wd)[^\n]{0,60}\b(?:md5|sha1)\b/i, "Use bcrypt or Argon2 for passwords."),
  R("chmod", "medium", "File opened to everybody", /\bchmod\s+(?:-R\s+)?0?777\b/, "Use 755 for programs and 644 for files."),
];
const DOCS_OK = new Set(["sql", "shell", "weak-hash", "tls", "cors", "chmod", "html"]); // shown as examples in documents
const PEN = { critical: 40, high: 15, medium: 5 };
export const mask = (s) => (s.length <= 10 ? s.slice(0, 2) + "••••" : s.slice(0, 6) + "••••••" + s.slice(-2));

export function scanFile(name, text) {
  const out = [], lines = text.split(/\r?\n/);
  for (const r of RULES) {
    if (DOCS_OK.has(r.id) && AGENT.test(name)) continue;
    if (r.files && !r.files.test(name)) continue;
    if (!r.files && !r.secret && !r.raw && !CODE.test(name) && !AGENT.test(name)) continue;
    if (r.multi) { const m = r.re.exec(text); if (m) out.push(hit(r, name, text.slice(0, m.index).split("\n").length, m[0])); continue; }
    let n = 0;
    for (let i = 0; i < lines.length && n < 5; i++) {
      const L = lines[i].length > 4000 ? lines[i].slice(0, 4000) : lines[i];
      const m = r.re.exec(L); if (!m || (r.skip && r.skip.test(L))) continue;
      out.push(hit(r, name, i + 1, r.secret ? L.replace(m[0], mask(m[0])) : L, r)); n++;
    }
  }
  return out;
}
// A line can hold several secrets, so every secret pattern is masked before a line is shown or saved.
function hit(r, file, line, text) {
  let t = text;
  for (const s of RULES) if (s.secret) t = t.replace(new RegExp(s.re.source, s.re.flags.replace("g", "") + "g"), (x) => (x.includes("••") ? x : mask(x)));
  t = t.replace(/[\u200B\u2060\u202A-\u202E\u2066-\u2069]|[\u{E0000}-\u{E007F}]/gu, "▮").trim();
  return { id: r.id, sev: r.sev, title: r.title, fix: r.fix, file, line, text: t.length > 160 ? t.slice(0, 160) + "…" : t };
}
export function scan(list) {
  const order = { critical: 0, high: 1, medium: 2 };
  const found = list.flatMap((f) => scanFile(f.name, f.text)).sort((a, b) => order[a.sev] - order[b.sev] || a.file.localeCompare(b.file) || a.line - b.line);
  const kinds = new Map(); found.forEach((f) => kinds.set(f.id, f.sev));
  const score = Math.max(0, 100 - [...kinds.values()].reduce((s, v) => s + PEN[v], 0));
  return { found, score, grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F", files: list.length };
}
export function scanMarkdown(name, r) {
  let md = `# Safety scan: ${name}\n\n**Grade ${r.grade}** (${r.score}/100). ${r.files} file${r.files === 1 ? "" : "s"} checked, ${r.found.length} finding${r.found.length === 1 ? "" : "s"}.\n\n`;
  if (!r.found.length) md += "No known risky patterns were found. This is a pattern check, so it cannot prove the code is safe.\n";
  for (const f of r.found) md += `## ${f.sev.toUpperCase()}: ${f.title}\n\n${f.file}, line ${f.line}\n\n\`\`\`\n${f.text}\n\`\`\`\n\n**Fix:** ${f.fix}\n\n`;
  return md + "\n_Made with SRK ECC, ShazVerse Technologies_\n";
}
