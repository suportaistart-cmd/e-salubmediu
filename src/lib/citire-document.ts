import Anthropic from "@anthropic-ai/sdk";

// Citirea automată a documentului de predare (aviz, bon de cântar, factură, proces-verbal).
// Rulează doar pe server: cheia ANTHROPIC_API_KEY nu ajunge în browser.
// Imaginea e trimisă doar pentru citire; nu se păstrează nimic în afara platformei.

export type CitireDocument = {
  tip_document: "aviz" | "bon de cântar" | "factură" | "proces-verbal" | "formular HG 1061" | null;
  numar_document: string | null;
  data: string | null; // AAAA-LL-ZZ
  cod_deseu: string | null; // „20 03 01”
  cantitate: number | null;
  unitate: "kg" | "t" | null;
  colector_cui: string | null;
  colector_denumire: string | null;
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["tip_document", "numar_document", "data", "cod_deseu", "cantitate", "unitate", "colector_cui", "colector_denumire"],
  properties: {
    tip_document: { anyOf: [{ type: "string", enum: ["aviz", "bon de cântar", "factură", "proces-verbal", "formular HG 1061"] }, { type: "null" }] },
    numar_document: { anyOf: [{ type: "string" }, { type: "null" }] },
    data: { anyOf: [{ type: "string" }, { type: "null" }] },
    cod_deseu: { anyOf: [{ type: "string" }, { type: "null" }] },
    cantitate: { anyOf: [{ type: "number" }, { type: "null" }] },
    unitate: { anyOf: [{ type: "string", enum: ["kg", "t"] }, { type: "null" }] },
    colector_cui: { anyOf: [{ type: "string" }, { type: "null" }] },
    colector_denumire: { anyOf: [{ type: "string" }, { type: "null" }] },
  },
} as const;

const INSTRUCTIUNI = `Citești un document românesc de predare a deșeurilor (aviz de însoțire, bon de cântar, factură, proces-verbal sau formular HG 1061/2008) fotografiat de o firmă care predă deșeuri unui colector.
Extrage exact ce scrie pe document, fără să ghicești:
- tip_document: tipul documentului.
- numar_document: seria și numărul, cum apar (ex. „CT 0012345”).
- data: data documentului, în formatul AAAA-LL-ZZ.
- cod_deseu: codul deșeului din Lista europeană (HG 856/2002), cu spații: „20 03 01”. Păstrează asteriscul dacă e periculos („15 01 10*”).
- cantitate și unitate: cantitatea predată pentru acel cod (greutatea netă la bonul de cântar), în kg sau t, cum scrie pe document.
- colector_cui și colector_denumire: firma care preia deșeul (furnizorul serviciului, cel care emite documentul), nu firma care predă. CUI doar cifrele, fără „RO”.
Dacă documentul are mai multe coduri, ia rândul cu cantitatea cea mai mare. Pune null la orice câmp care nu se vede sau nu se poate citi sigur.`;

const TIPURI_IMAGINE = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export function citireDisponibila() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function citesteDocument(fisier: File): Promise<CitireDocument> {
  const buf = Buffer.from(await fisier.arrayBuffer());
  if (buf.length > 5 * 1024 * 1024) throw new Error("Fișierul e prea mare pentru citire (maxim 5 MB).");
  const data = buf.toString("base64");
  const tip = fisier.type;
  let continut: Anthropic.Beta.BetaContentBlockParam;
  if (tip === "application/pdf") {
    continut = { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  } else if ((TIPURI_IMAGINE as readonly string[]).includes(tip)) {
    continut = { type: "image", source: { type: "base64", media_type: tip as (typeof TIPURI_IMAGINE)[number], data } };
  } else {
    throw new Error("Pot citi doar poze (JPG, PNG, WEBP) sau PDF.");
  }

  const client = new Anthropic();
  const raspuns = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: INSTRUCTIUNI,
    messages: [{ role: "user", content: [continut, { type: "text", text: "Extrage datele predării din acest document." }] }],
  });
  if (raspuns.stop_reason === "refusal") throw new Error("Documentul nu a putut fi citit. Completează câmpurile manual.");
  const text = raspuns.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new Error("Documentul nu a putut fi citit. Completează câmpurile manual.");
  return JSON.parse(text.text) as CitireDocument;
}
