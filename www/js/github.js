// Reads files from a public GitHub repo (no sign-in needed).
const TEXT = /\.(js|mjs|cjs|jsx|ts|tsx|py|java|kt|kts|swift|dart|php|rb|go|rs|c|h|cpp|cs|html?|css|vue|svelte|sh|bat|ps1|sql|xml|gradle|properties|ya?ml|json|toml|env|md|txt)$|(^|\/)(Dockerfile|\.env[\w.]*|\.mcp\.json|\.cursorrules)$/i;
const NOISE = /(^|\/)(node_modules|vendor|dist|build|\.git|assets\/www)\/|package-lock\.json|yarn\.lock|\.min\.|\.iife\./i;
export function parseRepo(s) {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(String(s).trim());
  return m ? { owner: m[1], repo: m[2] } : null;
}
export async function listRepo(s) {
  const r = parseRepo(s); if (!r) throw new Error("Type it like: name/repo, or paste the GitHub link");
  const q = await fetch(`https://api.github.com/repos/${r.owner}/${r.repo}/git/trees/HEAD?recursive=1`);
  if (q.status === 404) throw new Error("Repo not found. It must be public.");
  if (q.status === 403 || q.status === 429) throw new Error("GitHub's free limit is used up. Try again in an hour.");
  if (q.status === 409) throw new Error("This repo is empty.");
  if (!q.ok) throw new Error("GitHub error " + q.status);
  const j = await q.json();
  return { ...r, sha: j.sha, files: j.tree.filter((f) => f.type === "blob" && TEXT.test(f.path) && !NOISE.test(f.path) && f.size < 300000).map((f) => ({ path: f.path, size: f.size })), cut: !!j.truncated };
}
export async function readFiles(repo, paths, onOne) {
  const out = [], bad = []; let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < paths.length) {
      const p = paths[i++];
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${repo.sha}/${p.split("/").map(encodeURIComponent).join("/")}`);
        if (!r.ok) throw new Error(r.status); out.push({ name: p, text: await r.text() });
      } catch { bad.push(p); }
      if (onOne) onOne(out.length + bad.length, paths.length);
    }
  }));
  return { files: out.sort((a, b) => a.name.localeCompare(b.name)), bad };
}
