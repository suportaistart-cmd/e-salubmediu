import Anthropic from "@anthropic-ai/sdk";

// Apelul către serviciul AI ales de firmă, cu cheia ei. AI-ul primește doar textul și fișierul
// trimise aici și întoarce text; nu are acces la baza de date și nu poate face nicio acțiune.
export type Furnizor = "anthropic" | "google" | "openai";
export type ConfigAI = { furnizor: Furnizor; cheie: string; model: string; regiune_ue: boolean };
export type Fisier = { mime: string; base64: string };

export const MODEL_IMPLICIT: Record<Furnizor, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-6.2-sol",
  google: "gemini-3.8-flash",
};
export const NUME_FURNIZOR: Record<Furnizor, string> = { anthropic: "Anthropic (Claude)", google: "Google (Gemini)", openai: "OpenAI (ChatGPT)" };

const ASTEPTARE_MS = 60_000;

export class EroareAI extends Error {}

function mesajHttp(furnizor: Furnizor, status: number, corp: string): string {
  if (status === 401 || status === 403) return `${NUME_FURNIZOR[furnizor]} a refuzat cheia (cheie greșită, expirată sau fără drepturi).`;
  if (status === 402 || /credit|billing|quota|insufficient/i.test(corp)) return `${NUME_FURNIZOR[furnizor]}: contul nu are credit sau plata nu e activată.`;
  if (status === 404) return `${NUME_FURNIZOR[furnizor]}: modelul ales nu există sau nu e disponibil pentru cheia ta.`;
  if (status === 429) return `${NUME_FURNIZOR[furnizor]}: prea multe cereri sau limita contului atinsă. Încearcă peste câteva minute.`;
  return `${NUME_FURNIZOR[furnizor]} a răspuns cu eroare (${status}).`;
}

export async function cereAI(
  cfg: ConfigAI,
  c: { system: string; text: string; fisier?: Fisier; schema?: Record<string, unknown>; maxTokeni?: number },
): Promise<string> {
  const max = c.maxTokeni ?? 4000;
  if (cfg.furnizor === "anthropic") {
    const client = new Anthropic({ apiKey: cfg.cheie, timeout: ASTEPTARE_MS, maxRetries: 1 });
    const parti: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (c.fisier)
      parti.push(c.fisier.mime === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: c.fisier.base64 } }
        : { type: "image", source: { type: "base64", media_type: c.fisier.mime as "image/jpeg", data: c.fisier.base64 } });
    parti.push({ type: "text", text: c.text });
    try {
      const r = await client.beta.messages.create({
        model: cfg.model,
        max_tokens: max,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", ...(c.schema ? { format: { type: "json_schema" as const, schema: c.schema } } : {}) },
        system: c.system,
        messages: [{ role: "user", content: parti }],
      });
      if (r.stop_reason === "refusal") throw new EroareAI("Serviciul AI a refuzat cererea.");
      return r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    } catch (e) {
      if (e instanceof EroareAI) throw e;
      if (e instanceof Anthropic.APIError) throw new EroareAI(mesajHttp("anthropic", e.status ?? 0, e.message));
      throw new EroareAI("Serviciul AI nu a răspuns. Încearcă din nou.");
    }
  }

  let url: string, headers: Record<string, string>, corp: unknown;
  if (cfg.furnizor === "openai") {
    url = `https://${cfg.regiune_ue ? "eu.api.openai.com" : "api.openai.com"}/v1/responses`;
    headers = { Authorization: `Bearer ${cfg.cheie}`, "Content-Type": "application/json" };
    const parti: unknown[] = [{ type: "input_text", text: c.text }];
    if (c.fisier)
      parti.unshift(c.fisier.mime === "application/pdf"
        ? { type: "input_file", filename: "document.pdf", file_data: `data:application/pdf;base64,${c.fisier.base64}` }
        : { type: "input_image", image_url: `data:${c.fisier.mime};base64,${c.fisier.base64}` });
    corp = {
      model: cfg.model,
      max_output_tokens: max,
      input: [{ role: "system", content: c.system }, { role: "user", content: parti }],
      ...(c.schema ? { text: { format: { type: "json_schema", name: "raspuns", schema: c.schema, strict: true } } } : {}),
    };
  } else {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    headers = { "x-goog-api-key": cfg.cheie, "Content-Type": "application/json" };
    const parti: unknown[] = [{ text: c.schema ? `${c.text}\n\nRăspunde doar cu JSON după schema: ${JSON.stringify(c.schema)}` : c.text }];
    if (c.fisier) parti.unshift({ inline_data: { mime_type: c.fisier.mime, data: c.fisier.base64 } });
    corp = {
      system_instruction: { parts: [{ text: c.system }] },
      contents: [{ role: "user", parts: parti }],
      generationConfig: { maxOutputTokens: max, ...(c.schema ? { response_mime_type: "application/json" } : {}) },
    };
  }

  let r: Response;
  try {
    r = await fetch(url, { method: "POST", headers, body: JSON.stringify(corp), signal: AbortSignal.timeout(ASTEPTARE_MS) });
  } catch {
    throw new EroareAI("Serviciul AI nu a răspuns. Încearcă din nou.");
  }
  const text = await r.text();
  if (!r.ok) throw new EroareAI(mesajHttp(cfg.furnizor, r.status, text));
  const j = JSON.parse(text);
  if (cfg.furnizor === "openai") {
    type Iesire = { type: string; content?: { type: string; text?: string }[] };
    return ((j.output ?? []) as Iesire[]).flatMap((o) => (o.content ?? []).filter((p) => p.type === "output_text").map((p) => p.text ?? "")).join("");
  }
  type Parte = { text?: string };
  return ((j.candidates?.[0]?.content?.parts ?? []) as Parte[]).map((p) => p.text ?? "").join("");
}
