// SRK ECC — Google Gemini client (runs in the app; no server needed).
// Uses the public Generative Language REST API with the user's own API key.
const BASE = "https://generativelanguage.googleapis.com/v1beta";

export const DEFAULT_MODEL = "gemini-flash-latest";

function toolList(tools = []) {
  const out = [];
  if (tools.includes("google_search")) out.push({ google_search: {} });
  if (tools.includes("code_execution")) out.push({ code_execution: {} });
  if (tools.includes("url_context")) out.push({ url_context: {} });
  return out;
}

function partsText(parts = []) {
  let t = "";
  for (const p of parts) {
    if (p.text && !p.thought) t += p.text;
    else if (p.executableCode) t += "\n```" + (p.executableCode.language || "python").toLowerCase() + "\n" + p.executableCode.code + "\n```\n";
    else if (p.codeExecutionResult) t += "\n```output\n" + (p.codeExecutionResult.output || "") + "\n```\n";
  }
  return t;
}

function sourcesOf(cand) {
  const g = cand && cand.groundingMetadata;
  if (!g || !g.groundingChunks) return [];
  return g.groundingChunks.filter((c) => c.web).map((c) => ({ title: c.web.title || c.web.uri, url: c.web.uri }));
}

/** Keep the chosen model if the key still offers it, else the newest Flash. */
export function pickModel(list, wanted) {
  if (!list.length || list.some((m) => m.id === wanted)) return wanted;
  const flash = list.filter((m) => /flash/.test(m.id) && !/lite|image|tts|live|audio|preview|exp/.test(m.id));
  const num = (m) => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(m.id) || [])[1] || 0);
  return (flash.sort((a, b) => num(b) - num(a))[0] || list[0]).id;
}

/** List the models this key can use for text generation. */
export async function listModels(apiKey) {
  const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { "x-goog-api-key": apiKey } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || "HTTP " + r.status);
  return (j.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent") && /gemini/i.test(m.name))
    .map((m) => ({ id: m.name.replace(/^models\//, ""), label: m.displayName || m.name }));
}

/**
 * Make an LLM function for the engine.
 * llm({system, messages:[{role:'user'|'model', text}], tools, json, onToken, signal}) -> {text, sources}
 */
export function makeGemini({ apiKey, model = DEFAULT_MODEL, temperature = 0.7 }) {
  return async function llm({ system, messages, tools = [], json = false, onToken, signal }) {
    if (!apiKey) throw new Error("Add your Gemini API key in Settings first.");
    const body = {
      contents: messages.map((m) => ({ role: m.role === "model" ? "model" : "user", parts: [{ text: m.text }] })),
      generationConfig: { temperature },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    let t = json ? [] : toolList(tools);
    if (t.length) body.tools = t;
    if (json) body.generationConfig.responseMimeType = "application/json";

    const attempt = async (b) => {
      const url = `${BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(b), signal });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        const msg = (j.error && j.error.message) || "HTTP " + r.status;
        const e = new Error(msg); e.status = r.status; throw e;
      }
      let text = "", sources = [], buf = "", cut = false;
      const reader = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          let ev; try { ev = JSON.parse(line.slice(5)); } catch (e) { continue; }
          if (ev.error) throw new Error(ev.error.message || "Gemini error");
          const c = ev.candidates && ev.candidates[0];
          if (!c) continue;
          const piece = partsText(c.content && c.content.parts);
          if (piece) { text += piece; if (onToken) onToken(piece, text); }
          const s = sourcesOf(c); if (s.length) sources = s;
          if (c.finishReason === "MAX_TOKENS") cut = true;
          if (c.finishReason === "SAFETY") text += "\n\n_(Gemini stopped this answer for safety reasons.)_";
        }
      }
      if (cut) text += "\n\n_(The answer hit the model's length limit and is cut here. Ask for the rest in the follow-up box.)_";
      return { text: text.trim(), sources };
    };

    try {
      return await attempt(body);
    } catch (e) {
      // Some models refuse certain tool combinations — retry once without tools.
      if (e.status === 400 && body.tools) { delete body.tools; return await attempt(body); }
      if (e.status === 429) throw new Error("Gemini rate limit reached (free key). Wait a minute and try again, or pick a lighter model in Settings.");
      throw e;
    }
  };
}
