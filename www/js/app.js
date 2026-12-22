// SRK ECC screens. By ShazVerse Technologies, for Dr. M. Rajkumar.
import { makeGemini, listModels, pickModel, DEFAULT_MODEL } from "./gemini.js";
import { loadIndex, get, all, files as itemFiles, mainFile, stripFront, nice, search } from "./library.js";
import { TEAMS, newRun, execute, runMarkdown, systemFor, noteFor, stepTitle } from "./engine.js";
import { scan, scanMarkdown } from "./scan.js";
import { PRESETS, missing, kitFiles, zip } from "./kit.js";
import { listRepo, readFiles } from "./github.js";
import { mdToHtml, exportDocx, exportPdf, exportMarkdown } from "./export.js";
import { saveFile, share, copy, pickFiles, openUrl, textToB64 } from "./native.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const view = $("#view");
const KIND = { agent: "Agent", skill: "Skill", command: "Command", rules: "Rules" };
const MAX = 600000; // characters of attached files per run

const mem = {};
const store = {
  get(k, d) { try { const v = localStorage.getItem("srkecc." + k); return v == null ? d : JSON.parse(v); } catch { return k in mem ? mem[k] : d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem("srkecc." + k, JSON.stringify(v)); return true; } catch { return false; } },
};
const S = {
  set: Object.assign({ key: "", model: DEFAULT_MODEL, models: [], font: "large", theme: "light", simple: true, lang: "English", repo: "" }, store.get("settings", {})),
  kit: store.get("kit", []), hist: store.get("history", []),
};
const saveSet = () => { store.set("settings", S.set); look(); };
const saveKit = () => store.set("kit", S.kit);
function saveRun(run) {
  // attached files are not kept in history (size, privacy); only their names
  const slim = { ...run, attached: (run.attached || []).map((f) => ({ name: f.name })), chat: run.chat };
  S.hist = [slim, ...S.hist.filter((h) => h.id !== run.id)].slice(0, 40);
  while (!store.set("history", S.hist) && S.hist.length > 1) S.hist.pop();
}
function look() {
  document.body.classList.toggle("dark", S.set.theme === "dark");
  document.body.classList.toggle("fs-normal", S.set.font === "normal"); document.body.classList.toggle("fs-xl", S.set.font === "xl");
  const c = $("#keyChip"); c.textContent = S.set.key ? "AI ready" : "Add AI key"; c.classList.toggle("need", !S.set.key);
}
let tt; function toast(m) { if (!m) return; const t = $("#toast"); t.textContent = m; t.classList.remove("hidden"); clearTimeout(tt); tt = setTimeout(() => t.classList.add("hidden"), 3600); }
function sheet(html, bind) { const s = $("#sheet"), b = $(".sheet-body", s); b.innerHTML = html; b.scrollTop = 0; s.classList.remove("hidden"); s.onclick = (e) => { if (e.target === s) closeSheet(); }; bind(b); }
const closeSheet = () => $("#sheet").classList.add("hidden");
const llm = () => makeGemini({ apiKey: S.set.key, model: S.set.model, temperature: 0.4 });
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.name !== "AbortError") toast(String(e.message || e)); } };

// ---------------------------------------------------------------- navigation
let stack = [], tab = "home", onScreen = null;
const SCREENS = { home, library, kit, scan: scanScreen, settings };
function go(t) { tab = t; stack = []; show(SCREENS[t]); }
function push(fn) { stack.push(fn); show(fn); }
function show(fn) {
  onScreen = null; $("#title").textContent = "SRK ECC";
  $$("#tabs button").forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"); });
  $("#backBtn").classList.toggle("hidden", !stack.length); fn(); view.scrollTop = 0;
}
function back() {
  if (!$("#sheet").classList.contains("hidden")) { closeSheet(); return true; }
  if (stack.length) { stack.pop(); show(stack[stack.length - 1] || SCREENS[tab]); return true; }
  if (tab !== "home") { go("home"); return true; }
  return false;
}
window.srkBack = back; $("#backBtn").onclick = back; $("#keyChip").onclick = () => go("settings");
$$("#tabs button").forEach((b) => (b.onclick = () => go(b.dataset.tab)));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
document.addEventListener("click", (e) => { const a = e.target.closest("a[href^=http]"); if (a) { e.preventDefault(); openUrl(a.href); } });

// ---------------------------------------------------------------- shared pieces
const inKit = (id) => S.kit.includes(id);
function toggleKit(id) {
  if (inKit(id)) { S.kit = S.kit.filter((x) => x !== id); toast("Removed from your kit"); }
  else { S.kit.push(id); const m = missing([id]).filter((x) => !inKit(x)); S.kit.push(...m); toast(m.length ? `Added, with ${m.length} agent${m.length > 1 ? "s" : ""} it needs` : "Added to your kit"); }
  saveKit();
}
function itemList(el, items, limit = 60) {
  el.innerHTML = items.slice(0, limit).map((i) => `<li><button class="open" data-id="${esc(i.id)}"><b>${esc(nice(i.n))}</b><span class="kind">${KIND[i.t]}</span><span class="d">${esc(i.d)}</span></button><button class="side ${inKit(i.id) ? "on" : ""}" data-kit="${esc(i.id)}" aria-label="${inKit(i.id) ? "Remove from" : "Add to"} kit: ${esc(i.n)}">${inKit(i.id) ? "Added" : "Add"}</button></li>`).join("") + (items.length > limit ? `<li><button class="open" data-more><b>Show more</b> <span class="muted">${items.length - limit} left</span></button></li>` : "");
  el.classList.toggle("hidden", !items.length);
  el.onclick = (e) => {
    const k = e.target.closest("[data-kit]"), o = e.target.closest("[data-id]");
    if (k) { toggleKit(k.dataset.kit); const y = view.scrollTop; itemList(el, items, limit); view.scrollTop = y; const f = $(`[data-kit="${k.dataset.kit}"]`, el); if (f) f.focus(); }
    else if (o) push(() => itemScreen(o.dataset.id)); else if (e.target.closest("[data-more]")) itemList(el, items, limit + 120);
  };
}
/** File attach area: phone/PC files, public GitHub repo, or pasted code. */
function attach(el, list, { max = MAX, onChange = () => {} } = {}) {
  const size = () => list.reduce((s, f) => s + f.text.length, 0);
  const add = (fs, bad = []) => {
    let over = 0;
    for (const f of fs) { const i = list.findIndex((x) => x.name === f.name); if (i >= 0) list.splice(i, 1); if (size() + f.text.length > max) over++; else list.push(f); }
    draw(); onChange();
    if (over) toast(`${over} file${over > 1 ? "s" : ""} left out: too much for one go`); else if (bad.length) toast(`Could not read: ${bad.slice(0, 3).join(", ")}`);
  };
  const draw = () => {
    el.innerHTML = `<div class="row"><button class="btn" data-a="file">Choose files</button><button class="btn" data-a="git">From GitHub</button><button class="btn" data-a="paste">Paste code</button></div>
      <ul class="files">${list.slice(0, 8).map((f, i) => `<li><span>${esc(f.name)}</span><button data-x="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join("")}${list.length > 8 ? `<li><span class="muted">and ${list.length - 8} more</span><button data-clear>Remove all</button></li>` : ""}</ul>`;
    $("[data-a=file]", el).onclick = guard(async () => { const r = await pickFiles(); if (r.files.length || r.bad.length) add(r.files, r.bad); });
    $("[data-a=git]", el).onclick = () => gitSheet(add);
    $("[data-a=paste]", el).onclick = () => sheet(`<h2>Paste code</h2><label class="f" for="pn">File name</label><input type="text" id="pn" value="pasted.js"><label class="f" for="pt">Code</label><textarea id="pt" style="min-height:220px"></textarea><p></p><button class="btn primary wide" id="pok">Attach</button>`, (b) => { $("#pt", b).focus(); $("#pok", b).onclick = () => { const t = $("#pt", b).value; if (!t.trim()) return toast("Paste the code first"); closeSheet(); add([{ name: $("#pn", b).value.trim() || "pasted.txt", text: t }]); }; });
    $$("[data-x]", el).forEach((b) => (b.onclick = () => { list.splice(+b.dataset.x, 1); draw(); onChange(); }));
    const c = $("[data-clear]", el); if (c) c.onclick = () => { list.length = 0; draw(); onChange(); };
  };
  draw();
}
const SRC = /\.(js|mjs|jsx|ts|tsx|py|java|kt|php|html?|vue|swift|dart|go|rs|rb|cs)$/i;
function gitSheet(add) {
  sheet(`<h2>Files from GitHub</h2><p class="muted">Works with any public repo.</p><label class="f" for="gr">Repo name or link</label><input type="text" id="gr" value="${esc(S.set.repo)}" placeholder="name/repo" autocapitalize="off" spellcheck="false"><p></p><button class="btn primary wide" id="gl">Show files</button><div id="gx"></div>`, (b) => {
    const x = $("#gx", b), btn = $("#gl", b);
    $("#gr", b).onkeydown = (e) => { if (e.key === "Enter") btn.click(); };
    btn.onclick = async () => {
      btn.disabled = true; x.innerHTML = "<p class='muted'>Opening the repo…</p>";
      try {
        const repo = await listRepo($("#gr", b).value); S.set.repo = `${repo.owner}/${repo.repo}`; store.set("settings", S.set);
        if (!repo.files.length) throw new Error("No code files found in this repo.");
        const on = new Set(); let sum = 0;
        for (const f of [...repo.files].filter((f) => SRC.test(f.path)).sort((p, q) => q.size - p.size)) if (on.size < 25 && sum + f.size < 400000) { on.add(f.path); sum += f.size; }
        x.innerHTML = `<label class="f" for="gf">Find a file</label><input type="search" id="gf"><div class="row small"><button class="btn" id="ga">Tick all</button><button class="btn" id="gn">Untick all</button></div><div class="pick"></div><button class="btn primary wide" id="go"></button>`;
        const pick = $(".pick", x), shown = () => { const q = $("#gf", x).value.toLowerCase(); return repo.files.filter((f) => f.path.toLowerCase().includes(q)); };
        const n = () => { $("#go", x).textContent = `Attach ${on.size} file${on.size === 1 ? "" : "s"}`; $("#go", x).disabled = !on.size; };
        const draw = () => { pick.innerHTML = shown().slice(0, 400).map((f) => `<label><input type="checkbox" data-p="${esc(f.path)}" ${on.has(f.path) ? "checked" : ""}><span>${esc(f.path)}</span><small class="muted">${Math.max(1, Math.round(f.size / 1024))} KB</small></label>`).join(""); n(); };
        pick.onchange = (e) => { const p = e.target.dataset.p; e.target.checked ? on.add(p) : on.delete(p); n(); };
        $("#gf", x).oninput = draw; $("#ga", x).onclick = () => { shown().forEach((f) => on.add(f.path)); draw(); }; $("#gn", x).onclick = () => { shown().forEach((f) => on.delete(f.path)); draw(); };
        $("#go", x).onclick = guard(async () => { const g = $("#go", x); g.disabled = true; const r = await readFiles(repo, [...on].slice(0, 300), (d, t) => (g.textContent = `Reading ${d} of ${t}…`)); closeSheet(); add(r.files, r.bad); });
        draw();
      } catch (e) { x.innerHTML = `<p style="color:var(--crit);margin-top:14px">${esc(e instanceof TypeError ? "No internet, or GitHub could not be reached." : e.message)}</p>`; }
      btn.disabled = false;
    };
  });
}
function exportRow(el, title, md) {
  el.innerHTML = `<button class="btn" data-e="docx">Word</button><button class="btn" data-e="pdf">PDF</button><button class="btn" data-e="md">Markdown</button><button class="btn" data-e="copy">Copy</button><button class="btn" data-e="share">Share</button>`;
  el.onclick = guard(async (e) => {
    const k = e.target.dataset && e.target.dataset.e; if (!k) return; const t = md();
    toast(k === "docx" ? await exportDocx(title, t) : k === "pdf" ? await exportPdf(title, t) : k === "md" ? await exportMarkdown(title, t) : k === "copy" ? await copy(t) : await share(title, t));
  });
}

// ---------------------------------------------------------------- home
let ask = "";
function home() {
  view.innerHTML = `<h2>What do you want done?</h2>
    <input type="search" id="ask" value="${esc(ask)}" placeholder="For example: check my clinic app is safe" aria-label="What do you want done?">
    <div id="found" class="hidden"><h3>Best match</h3><ul class="list" id="fl"></ul></div>
    <div id="rest"><h3>Ready teams</h3><div class="teams">${TEAMS.map((t) => `<button class="team" data-t="${t.id}"><b>${esc(t.name)}</b><span>${esc(t.d)}</span></button>`).join("")}</div>
    <div id="hist"></div></div>`;
  $$("[data-t]").forEach((b) => (b.onclick = () => push(() => teamForm(b.dataset.t))));
  const q = $("#ask"), upd = () => {
    ask = q.value; const r = ask.trim().length > 1 ? search(ask).slice(0, 8) : [];
    $("#found").classList.toggle("hidden", ask.trim().length < 2); $("#rest").classList.toggle("hidden", r.length > 0);
    if (r.length) itemList($("#fl"), r); else $("#fl").innerHTML = "<li><span class='open muted'>Nothing matches. Try other words, or use a ready team below.</span></li>", $("#fl").classList.remove("hidden");
  };
  q.oninput = upd; upd();
  if (S.hist.length) {
    $("#hist").innerHTML = `<h3>Earlier work</h3><ul class="list">${S.hist.map((h) => `<li><button class="open" data-h="${h.id}"><b>${esc(h.name)}</b><span class="d">${esc(h.task || h.attached.map((f) => f.name).join(", "))}</span><span class="small muted">${new Date(h.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${h.status === "done" ? "" : ", not finished"}</span></button><button class="side" style="color:var(--crit)" data-del="${h.id}" aria-label="Delete ${esc(h.name)}">Delete</button></li>`).join("")}</ul>`;
    $$("[data-h]").forEach((b) => (b.onclick = () => { const r = live.get(b.dataset.h) || S.hist.find((h) => h.id === b.dataset.h); push(() => runScreen(r)); }));
    $$("[data-del]").forEach((b) => (b.onclick = () => { S.hist = S.hist.filter((h) => h.id !== b.dataset.del); store.set("history", S.hist); home(); }));
  }
}

// ---------------------------------------------------------------- start a run
function runForm({ title, intro, askText, steps, wantFiles, draft }) {
  $("#title").textContent = title;
  view.innerHTML = `<h2>${esc(title)}</h2><p class="muted">${esc(intro)}</p>
    ${steps.length > 1 ? `<p class="small"><b>Team:</b> ${steps.map(stepTitle).map(esc).join(", then ")}</p>` : ""}
    <label class="f" for="task">${esc(askText)}</label><textarea id="task">${esc(draft.task)}</textarea>
    <label class="f">${wantFiles ? "Code or files to work on" : "Files (if any)"}</label><div id="att"></div>
    <div class="two"><div><label class="f" for="lang">Answer in</label><select id="lang">${["English", "Tamil", "Hindi"].map((l) => `<option ${l === S.set.lang ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    <div><label class="f">&nbsp;</label><label class="check"><input type="checkbox" id="simple" ${S.set.simple ? "checked" : ""}>Explain in simple words</label></div></div>
    <p></p><button class="btn primary wide" id="start">Start</button>
    <p class="small muted" style="margin-top:10px">Your request and files go to Google Gemini. Do not attach real patient records.</p>`;
  attach($("#att"), draft.files);
  $("#task").oninput = (e) => (draft.task = e.target.value);
  $("#lang").onchange = (e) => { S.set.lang = e.target.value; store.set("settings", S.set); };
  $("#simple").onchange = (e) => { S.set.simple = e.target.checked; store.set("settings", S.set); };
  $("#start").onclick = () => {
    if (!draft.task.trim() && !draft.files.length) { toast("Write what you want, or attach a file"); return $("#task").focus(); }
    if (!S.set.key) { toast("Add your free Gemini key first"); return push(settings); }
    const run = newRun({ name: title, steps, task: draft.task.trim(), attached: draft.files.slice(), opts: { simple: S.set.simple, lang: S.set.lang } });
    stack.pop(); push(() => runScreen(run)); startRun(run);
  };
}
const drafts = {};
const draftOf = (k) => (drafts[k] ||= { task: "", files: [] });
function teamForm(id) { const t = TEAMS.find((x) => x.id === id); runForm({ title: t.name, intro: t.d, askText: t.ask, steps: t.steps, wantFiles: t.files, draft: draftOf(id) }); }
function itemForm(id) { const i = get(id); runForm({ title: nice(i.n), intro: i.d, askText: "What should it do for you?", steps: [id], wantFiles: /review|resolver|secur|simplif|optimi/.test(i.n), draft: draftOf(id) }); }

const live = new Map(), ctrl = new Map();
async function startRun(run) {
  const c = new AbortController(); ctrl.set(run.id, c); live.set(run.id, run);
  let last = 0;
  await execute(run, { llm: llm(), signal: c.signal, onChange: (r, i, streaming) => {
    if (streaming && Date.now() - last < 180) return; last = Date.now();
    if (!streaming) saveRun(r);
    if (onScreen === r.id) drawRun(r, i, streaming);
  } });
  ctrl.delete(run.id); saveRun(run); if (onScreen === run.id) drawRun(run);
}

// ---------------------------------------------------------------- run + result
function runScreen(run) { $("#title").textContent = run.name; view.innerHTML = `<h2>${esc(run.name)}</h2>${run.task ? `<p class="muted">${esc(run.task.length > 300 ? run.task.slice(0, 300) + "…" : run.task)}</p>` : ""}<div id="steps"></div><div id="after"></div>`; onScreen = run.id; $("#steps").dataset.n = ""; drawRun(run); }
const STATE = { wait: "Waiting", running: "Working", done: "Done", error: "Stopped" };
function drawRun(run, idx, streaming) {
  const el = $("#steps"); if (!el) return; const lastDone = run.status === "done" ? run.steps.length - 1 : -1;
  if (streaming && el.children[idx]) { const m = $(".md", el.children[idx]); m.innerHTML = mdToHtml(run.steps[idx].text); return; }
  el.innerHTML = run.steps.map((s, i) => `<details class="step" ${s.status === "running" || i === lastDone || run.steps.length === 1 ? "open" : ""}><summary><i class="dot ${s.status}"></i><span>${esc(s.title)}</span><small class="muted">${STATE[s.status]}</small></summary><div class="md">${s.text ? mdToHtml(s.text) : s.status === "running" ? "<p class='muted'>Reading and thinking…</p>" : ""}</div></details>`).join("");
  const a = $("#after"), busy = ctrl.has(run.id);
  if (busy) { a.innerHTML = `<button class="btn danger wide" id="stop">Stop</button>`; $("#stop").onclick = () => ctrl.get(run.id)?.abort(); return; }
  if (run.status !== "done") {
    const lost = (run.attached || []).some((f) => f.text == null);
    a.innerHTML = `<div class="box ${run.error ? "err" : ""}"><b>${run.error ? "This step did not finish" : "Not finished"}</b>${run.error ? `<p>${esc(run.error)}</p>` : ""}<p class="muted">Finished steps are kept.${lost ? " The attached files were not saved, so start again to include them." : ""}</p>${lost ? "" : `<button class="btn primary" id="cont">Continue</button>`}</div>`;
    const c = $("#cont"); if (c) c.onclick = () => { startRun(run); };
    if (!run.steps.some((s) => s.text)) return;
  } else a.innerHTML = "";
  a.insertAdjacentHTML("beforeend", `<div class="row" id="ex"></div>${run.status === "done" ? `<div id="chat"></div><div class="sticky"><label class="f" for="fq">Ask a follow-up</label><textarea id="fq" style="min-height:60px" placeholder="For example: give me the corrected file"></textarea><p></p><button class="btn primary wide" id="fs">Send</button></div>` : ""}`);
  exportRow($("#ex"), run.name, () => runMarkdown(run) + chatMd(run));
  if (run.status === "done") followUp(run);
}
const chatMd = (run) => ((run.chat || []).length ? "\n\n# Follow-up\n\n" + run.chat.map((m) => (m.role === "user" ? `**You:** ${m.text}` : m.text)).join("\n\n") : "");
function followUp(run) {
  run.chat ||= [];
  const draw = () => ($("#chat").innerHTML = run.chat.map((m) => `<div class="box md"><b class="small muted">${m.role === "user" ? "You" : "SRK ECC"}</b>${mdToHtml(m.text)}</div>`).join(""));
  draw();
  $("#fs").onclick = async () => {
    const q = $("#fq").value.trim(); if (!q) return; if (!S.set.key) return go("settings");
    const b = $("#fs"); b.disabled = true; b.textContent = "Working…"; $("#fq").value = "";
    run.chat.push({ role: "user", text: q }); draw();
    try {
      const last = run.steps[run.steps.length - 1].step;
      const system = typeof last === "string" ? await systemFor(last, run.opts) : noteFor(run.opts);
      const fl = (run.attached || []).filter((f) => f.text != null);
      const base = runMarkdown(run) + (fl.length ? "\n\n# Attached files\n\n" + fl.map((f) => `## ${f.name}\n\`\`\`\`\n${f.text}\n\`\`\`\``).join("\n\n") : "");
      const msg = { role: "model", text: "…" }, sent = run.chat.slice(); run.chat.push(msg);
      try {
        const r = await llm()({ system, messages: [{ role: "user", text: base }, { role: "model", text: "Ready for your follow-up." }, ...sent], onToken: (_p, t) => { msg.text = t; if (onScreen === run.id) draw(); } });
        if (!r.text) throw new Error("The AI sent back an empty answer."); msg.text = r.text;
      } catch (e) { run.chat.pop(); throw e; }
    } catch (e) { run.chat.pop(); toast(String(e.message || e)); if ($("#fq")) $("#fq").value = q; }
    saveRun(run); if (onScreen === run.id) { draw(); b.disabled = false; b.textContent = "Send"; }
  };
}

// ---------------------------------------------------------------- library
const F = { q: "", type: "", cat: "" };
function library() {
  const cats = [...new Set(all().map((i) => i.c))].sort();
  view.innerHTML = `<h2>Library</h2><input type="search" id="lq" value="${esc(F.q)}" placeholder="Search ${all().length} agents, skills, commands and rules" aria-label="Search the library">
    <div class="filters"><select id="lt" aria-label="Type"><option value="">All types</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${F.type === k ? "selected" : ""}>${v === "Rules" ? v : v + "s"}</option>`).join("")}</select>
    <select id="lc" aria-label="Subject"><option value="">All subjects</option>${cats.map((c) => `<option ${F.cat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
    <p class="small muted" id="ln"></p><ul class="list" id="ll"></ul>`;
  const upd = () => { F.q = $("#lq").value; F.type = $("#lt").value; F.cat = $("#lc").value; const r = search(F.q, F); $("#ln").textContent = r.length ? `${r.length} found` : "Nothing found. Try another word or clear the filters."; itemList($("#ll"), r); };
  $("#lq").oninput = $("#lt").onchange = $("#lc").onchange = upd; upd();
}
function itemScreen(id) {
  const i = get(id); $("#title").textContent = nice(i.n);
  view.innerHTML = `<h2>${esc(nice(i.n))}</h2><p>${esc(i.d)}</p><p class="small muted">${KIND[i.t]}, ${esc(i.c)}. From ECC${i.by ? ", by " + esc(i.by) : ""}${i.lic ? ". Licence " + esc(i.lic) : ""}</p>
    <div class="row"><button class="btn primary" id="run">Use it now</button><button class="btn" id="ak">${inKit(id) ? "Remove from kit" : "Add to kit"}</button><button class="btn" id="cp">Copy</button><button class="btn" id="dl">Save file</button></div>
    <h3>Full instructions</h3><div id="body" class="box md"><p class="muted">Opening…</p></div>`;
  $("#run").onclick = () => push(() => itemForm(id));
  $("#ak").onclick = () => { toggleKit(id); $("#ak").textContent = inKit(id) ? "Remove from kit" : "Add to kit"; };
  itemFiles(id).then((f) => {
    const m = mainFile(i, f), names = Object.keys(f), body = $("#body"); if (!body || $("#title").textContent !== nice(i.n)) return;
    const draw = (n) => { $("#fb").innerHTML = /\.md$/.test(n) ? mdToHtml(stripFront(f[n])) : `<pre><code>${esc(f[n])}</code></pre>`; };
    body.innerHTML = (names.length > 1 ? `<select id="fn" aria-label="File">${names.map((n) => `<option ${n === m ? "selected" : ""}>${esc(n)}</option>`).join("")}</select><p></p>` : "") + `<div id="fb"></div>`;
    draw(m); if ($("#fn")) $("#fn").onchange = (e) => draw(e.target.value);
    const cur = () => ($("#fn") ? $("#fn").value : m);
    $("#cp").onclick = guard(async () => toast(await copy(f[cur()])));
    $("#dl").onclick = guard(async () => toast(await saveFile(cur() === "SKILL.md" ? i.n + "-SKILL.md" : cur().split("/").pop(), textToB64(f[cur()]), "text/plain")));
  }).catch((e) => { if ($("#body")) $("#body").textContent = e.message; });
}

// ---------------------------------------------------------------- kit
function kit() {
  const items = S.kit.map(get).filter(Boolean), miss = missing(S.kit);
  view.innerHTML = `<h2>My kit for Claude Code</h2><p class="muted">Choose what you need and save one zip. On your PC, extract it and double-click Install-Kit.bat.</p>
    <h3>Start from a ready kit</h3><div class="teams">${PRESETS.map((p, n) => `<button class="team" data-p="${n}"><b>${esc(p.name)}</b><span>${esc(p.d)}</span></button>`).join("")}</div>
    <h3>${items.length ? `In your kit: ${items.length}` : "Your kit is empty"}</h3>
    ${miss.length ? `<div class="box"><p>${miss.length === 1 ? "One agent is" : miss.length + " agents are"} used by your kit but not in it: ${esc(miss.map((m) => m.slice(6)).join(", "))}.</p><button class="btn" id="addm">Add ${miss.length === 1 ? "it" : "them"}</button></div>` : ""}
    ${items.length ? `<div class="row" style="margin-bottom:12px"><button class="btn primary" id="zip">Save kit (.zip)</button><button class="btn danger" id="clr">Empty the kit</button></div>` : `<p class="muted">Tap a ready kit above, or press Add on anything in the Library.</p>`}
    <ul class="list ${items.length ? "" : "hidden"}">${items.map((i) => `<li><button class="open" data-o="${esc(i.id)}"><b>${esc(nice(i.n))}</b><span class="kind">${KIND[i.t]}</span></button><button class="side" style="color:var(--crit)" data-r="${esc(i.id)}" aria-label="Remove ${esc(i.n)}">Remove</button></li>`).join("")}</ul>
    <h3>Want all of ECC on your PC?</h3><p class="muted">The full plugin also adds automatic checks (hooks). Type these two lines inside Claude Code:</p><pre class="box" style="white-space:pre-wrap;overflow-wrap:anywhere">/plugin marketplace add https://github.com/affaan-m/ECC
/plugin install ecc@ecc</pre><p class="muted small">Use either the full plugin or a kit, not both, or you will see everything twice.</p>`;
  $$("[data-p]").forEach((b) => (b.onclick = () => { const p = PRESETS[+b.dataset.p], n = S.kit.length; S.kit = [...new Set([...S.kit, ...p.ids])]; saveKit(); kit(); toast(S.kit.length > n ? `${S.kit.length - n} added from ${p.name}` : "Already in your kit"); }));
  $$("[data-o]").forEach((b) => (b.onclick = () => push(() => itemScreen(b.dataset.o))));
  $$("[data-r]").forEach((b) => (b.onclick = () => { S.kit = S.kit.filter((x) => x !== b.dataset.r); saveKit(); const y = view.scrollTop; kit(); view.scrollTop = y; }));
  if (miss.length) $("#addm").onclick = () => { S.kit.push(...miss); saveKit(); kit(); };
  if (items.length) {
    $("#clr").onclick = () => { S.kit = []; saveKit(); kit(); };
    $("#zip").onclick = guard(async () => {
      const b = $("#zip"); b.disabled = true;
      try {
        const lic = window.__SRKDATA ? window.__SRKDATA.license : await (await fetch("data/LICENSE-ECC.txt")).text();
        const u = zip(await kitFiles(S.kit, lic)); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
        toast(await saveFile("SRK-ECC-Kit.zip", btoa(s), "application/zip"));
      } finally { b.disabled = false; }
    });
  }
}

// ---------------------------------------------------------------- scan
const SC = { files: [], res: null };
function scanScreen() {
  view.innerHTML = `<h2>Safety scan</h2><p class="muted">Looks for leaked keys and passwords, unsafe AI-tool settings, hidden instructions and risky code. The check runs on this device, with no AI key.</p><div id="sa"></div><button class="btn primary wide" id="sb">Scan</button><div id="sr" style="margin-top:20px"></div>`;
  attach($("#sa"), SC.files, { max: 12e6, onChange: () => { SC.res = null; drawScan(); } });
  $("#sb").onclick = () => { if (!SC.files.length) return toast("Choose files or a GitHub repo first"); SC.res = scan(SC.files); drawScan(); $("#sr").scrollIntoView(); };
  drawScan();
}
function drawScan() {
  const r = SC.res, el = $("#sr"); if (!el) return; if (!r) { el.innerHTML = ""; return; }
  const name = SC.files.length === 1 ? SC.files[0].name : `${SC.files.length} files`;
  el.innerHTML = `<div class="box grade"><strong style="color:var(${r.score >= 75 ? "--accent" : r.score >= 60 ? "--med" : "--crit"})">${r.grade}</strong><div><b>${r.found.length ? `${r.found.length} thing${r.found.length > 1 ? "s" : ""} to check` : "Nothing risky found"}</b><br><span class="muted">${r.files} file${r.files > 1 ? "s" : ""} checked. This finds known patterns; it cannot prove code is safe.</span></div></div>
    <div class="row" id="sx"></div><p></p><button class="btn wide" id="deep">Ask the security team to look deeper</button>
    ${r.found.map((f) => `<div class="find ${f.sev}"><span class="sev">${nice(f.sev)}</span> <b>${esc(f.title)}</b><div class="small muted" style="overflow-wrap:anywhere">${esc(f.file)}, line ${f.line}</div><pre>${esc(f.text)}</pre><div><b>Fix:</b> ${esc(f.fix)}</div></div>`).join("")}`;
  exportRow($("#sx"), "Safety scan " + name, () => scanMarkdown(name, r));
  $("#deep").onclick = () => {
    if (r.found.some((f) => f.id.startsWith("key-") || f.id === "db-url" || f.id === "password")) return toast("Remove the keys and passwords from these files first. The deeper check sends them to Google.");
    const d = draftOf("review"); let n = 0; d.files = SC.files.filter((f) => (n += f.text.length) <= MAX); d.task = d.task || "Focus on security problems."; push(() => teamForm("review"));
  };
}

// ---------------------------------------------------------------- settings
function settings() {
  const s = S.set;
  view.innerHTML = `<h2>Settings</h2>
    <label class="f" for="key">Google Gemini key</label><input type="password" id="key" value="${esc(s.key)}" autocomplete="off" placeholder="Paste your free key"><p class="small muted" style="margin-top:6px">Free from <a href="https://aistudio.google.com/apikey">Google AI Studio</a>. Kept only on this device. The Library, kit and scan work without it.</p>
    <button class="btn primary" id="sk">Save and check key</button> <span id="ks" role="status"></span>
    <label class="f" for="model">AI model</label><select id="model">${(s.models.length ? s.models : [{ id: s.model, label: s.model }]).map((m) => `<option value="${esc(m.id)}" ${m.id === s.model ? "selected" : ""}>${esc(m.label)}</option>`).join("")}</select>
    <div class="two"><div><label class="f" for="font">Text size</label><select id="font"><option value="normal">Normal</option><option value="large">Large</option><option value="xl">Extra large</option></select></div>
    <div><label class="f" for="theme">Colours</label><select id="theme"><option value="light">Light</option><option value="dark">Dark</option></select></div></div>
    <h3>About</h3><p>SRK ECC, by Dr. M. Rajkumar, ShazVerse Technologies.</p><p class="muted">Agents, skills, commands and rules come from <a href="https://github.com/affaan-m/ECC">ECC</a> by Affaan Mustafa and contributors (MIT licence unless an item says otherwise), version ${esc(VER)}.</p>`;
  $("#font").value = s.font; $("#theme").value = s.theme;
  $("#font").onchange = (e) => { s.font = e.target.value; saveSet(); }; $("#theme").onchange = (e) => { s.theme = e.target.value; saveSet(); }; $("#model").onchange = (e) => { s.model = e.target.value; saveSet(); };
  $("#sk").onclick = async () => {
    const k = $("#key").value.trim(), st = $("#ks"); if (!k) { s.key = ""; saveSet(); st.textContent = "Key removed"; return; }
    st.textContent = "Checking…";
    try { s.models = await listModels(k); s.key = k; s.model = pickModel(s.models, s.model); saveSet(); if ($("#ks") === st) { settings(); $("#ks").textContent = "Key works"; } }
    catch (e) { st.textContent = e instanceof TypeError ? "No internet. Try again." : "Key not accepted: " + e.message; }
  };
}

let VER = "";
look();
loadIndex().then((d) => { VER = d.version; S.kit = S.kit.filter(get); go("home"); }).catch((e) => (view.textContent = "Could not open the library: " + e.message));
