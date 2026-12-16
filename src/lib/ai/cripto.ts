import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Cheile AI ale firmelor se criptează cu AES-256-GCM. Cheia platformei (SALUBMEDIU_CHEIE_AI,
// 32 de octeți în base64) există doar în variabilele de mediu ale serverului, nu în baza de date.
function cheiePlatforma(): Buffer {
  const k = Buffer.from(process.env.SALUBMEDIU_CHEIE_AI ?? "", "base64");
  if (k.length !== 32) throw new Error("Modulul AI nu este configurat pe server (lipsește SALUBMEDIU_CHEIE_AI).");
  return k;
}

export const criptareDisponibila = () => Buffer.from(process.env.SALUBMEDIU_CHEIE_AI ?? "", "base64").length === 32;

// firmaId intră ca date asociate: o cheie criptată copiată la altă firmă nu se mai poate decripta.
export function cripteaza(text: string, firmaId: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", cheiePlatforma(), iv);
  c.setAAD(Buffer.from(firmaId));
  const date = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `v1:${iv.toString("base64")}:${c.getAuthTag().toString("base64")}:${date.toString("base64")}`;
}

export function decripteaza(sir: string, firmaId: string): string {
  const [v, iv, tag, date] = sir.split(":");
  if (v !== "v1" || !iv || !tag || !date) throw new Error("Cheia salvată nu poate fi citită. Pune cheia din nou.");
  const d = createDecipheriv("aes-256-gcm", cheiePlatforma(), Buffer.from(iv, "base64"));
  d.setAAD(Buffer.from(firmaId));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(date, "base64")), d.final()]).toString("utf8");
}
