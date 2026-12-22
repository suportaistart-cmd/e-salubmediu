import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg, lei } from "@/lib/format";
import { anexeRand, dosarAn, numeColector, numeDocument, numePersoana } from "../date";
import { pdfNou } from "./document";

export const maxDuration = 60;

const dovada = (l: string[]) => (l.length === 0 ? "cu dovadă" : `lipsește dovada: ${l.join("; ")}`);

// Dosarul de control într-un singur PDF: tabelele, apoi copiile documentelor, fiecare cu numărul anexei ei.
export async function GET(req: Request, { params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const an = Number(new URL(req.url).searchParams.get("an")) || anCurent() - 1;
  const { sb, firma: f } = await contextFirma(firma);
  const d = await dosarAn(sb, firma, an);
  const pdf = await pdfNou();

  pdf.text(`Dosar de control: gestiunea deșeurilor, anul ${an}`, { gras: true, marime: 14 });
  pdf.text(`${f.denumire}, CUI ${f.cui}${f.sediu ? `, ${f.sediu}` : ""}`);
  if (d.total > 0) pdf.text(`Dovada predării: ${d.cuDovada} din ${d.total} cu dovadă completă.`, { gras: true, spatiu: 4 });

  const titlu = (t: string) => pdf.text(t, { gras: true, marime: 11, spatiu: 14 });
  titlu("1. Evidența gestiunii deșeurilor (HG 856/2002, Anexa 1)");
  for (const { p, randuri } of d.evidenta) {
    pdf.text(`${p.denumire}, ${p.adresa}`, { spatiu: 6 });
    if (randuri.length === 0) pdf.text("Nicio predare.");
    else pdf.tabel(
      [{ titlu: "Luna", latime: 0.12 }, { titlu: "Cod", latime: 0.13 }, { titlu: "Generat", latime: 0.18 }, { titlu: "Valorificat", latime: 0.18 }, { titlu: "Eliminat", latime: 0.18 }, { titlu: "Dovada", latime: 0.21 }],
      randuri.map((x) => [x.luna.slice(0, 7), x.cod_deseu, kg(x.total_kg), kg(x.valorificare_kg ?? 0), kg(x.eliminare_kg ?? 0), anexeRand(d, p.id, x).join(", ")]));
  }

  titlu("2. Dovada predării: deșeuri municipale, prin operatorul de salubrizare al UAT");
  if (d.municipal.length === 0) pdf.text(`Nicio cantitate pe declarația de impunere în ${an}.`);
  else pdf.tabel(
    [{ titlu: "Nr.", latime: 0.06 }, { titlu: "Punct de lucru", latime: 0.14 }, { titlu: "Decizia de impunere", latime: 0.19 }, { titlu: "Cantități pe an", latime: 0.25 }, { titlu: "Plăți", latime: 0.19 }, { titlu: "Dovada", latime: 0.17 }],
    d.municipal.map((m) => [m.nr, m.punct.denumire,
      m.decizie ? `nr. ${m.decizie.numar} din ${fData(m.decizie.data)}\n${lei(m.decizie.suma)}` : "—",
      m.cantitati.map((q) => `${q.nume}: ${q.mc != null ? `${Number(q.mc).toLocaleString("ro-RO")} m³, ` : ""}${kg(q.kg)}`).join("\n") || "—",
      m.plati.map((p) => `${fData(p.data)}, ${lei(p.suma)}${p.document_id ? "" : " (fără copie)"}`).join("\n") || "—",
      dovada(m.lipsuri)]));

  titlu("3. Dovada predării: predări cu document");
  if (d.predari.length === 0) pdf.text(`Nicio predare cu document în ${an}.`);
  else pdf.tabel(
    [{ titlu: "Nr.", latime: 0.06 }, { titlu: "Data", latime: 0.11 }, { titlu: "Cod", latime: 0.09 }, { titlu: "Cantitate", latime: 0.12 }, { titlu: "Colector", latime: 0.24 }, { titlu: "Document", latime: 0.17 }, { titlu: "Dovada", latime: 0.21 }],
    d.predari.map((p) => [p.nr, fData(p.data), p.cod_deseu, kg(p.cantitate_kg),
      [numeColector(p), p.contract && `contract nr. ${p.contract.numar}`, p.autorizatie && `autorizația nr. ${p.autorizatie.numar}`].filter(Boolean).join("\n"),
      numeDocument(p), dovada(p.lipsuri)]));

  titlu("4. Contracte și autorizațiile colectorilor");
  if (d.contracte.length === 0) pdf.text(`Niciun contract valabil în ${an}.`);
  for (const k of d.contracte) {
    const a = d.autorizatii.filter((x) => x.colector_id === k.colector_id).map((x) => `; autorizația nr. ${x.numar}${x.emitent ? `, ${x.emitent}` : ""}, valabilă până la ${fData(x.valabil_pana_la)}`).join("");
    pdf.text(`• ${numeColector(k)}, contract nr. ${k.numar} din ${fData(k.data)}${k.valabil_pana_la ? `, valabil până la ${fData(k.valabil_pana_la)}` : ""} ${k.tip === "colector_separat" ? `(separat: ${k.coduri_deseuri.join(", ")})` : "(operatorul UAT)"}${k.document_id ? "" : " (fără copie)"}${a}`, { spatiu: 2 });
  }

  titlu("5. Persoane desemnate");
  if (d.persoane.length === 0) pdf.text("Lipsește numirea responsabilului cu gestiunea deșeurilor.");
  for (const p of d.persoane) pdf.text(`• ${numePersoana(p)}`);
  pdf.text(`Generat de SalubMediu la ${new Date().toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}. Platforma păstrează documentele; nu confirmă plăți sau cantități.`, { marime: 7, spatiu: 14 });

  // Copiile, în ordinea din dosar. Un document folosit la mai multe anexe intră o singură dată.
  const copii = new Map<string, string[]>();
  const adauga = (id: string | null | undefined, t: string) => { if (id) copii.set(id, [...(copii.get(id) ?? []), t]); };
  for (const m of d.municipal) {
    adauga(m.decizie?.document_id, `${m.nr}: decizia de impunere nr. ${m.decizie?.numar}`);
    for (const p of m.plati) adauga(p.document_id, `${m.nr}: dovada plății din ${fData(p.data)}`);
  }
  for (const p of d.predari) adauga(p.document_id, `${p.nr}: ${numeDocument(p)}`);
  for (const k of new Map([...d.contracte, ...d.predari.flatMap((p) => p.contract ?? [])].map((k) => [k.id, k])).values()) adauga(k.document_id, `Contract nr. ${k.numar}, ${numeColector(k)}`);
  for (const a of d.autorizatii) if (a.document_link?.startsWith("document:")) adauga(a.document_link.slice(9), `Autorizația nr. ${a.numar}`);

  // RLS lasă doar documentele firmei; autorizațiile încărcate de altă firmă nu apar aici.
  const cai = new Map<string, string>();
  const id = [...copii.keys()];
  for (let i = 0; i < id.length; i += 100) {
    const { data, error } = await sb.from("documente").select("id, cale_storage").eq("firma_id", firma).in("id", id.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const x of data ?? []) cai.set(x.id, x.cale_storage);
  }
  const deInclus = id.filter((x) => cai.has(x));
  for (let i = 0; i < deInclus.length; i += 6) {
    const lot = await Promise.all(deInclus.slice(i, i + 6).map(async (x) => {
      const { data } = await sb.storage.from("documente").download(cai.get(x)!);
      return { t: copii.get(x)!.join("; "), octeti: data ? new Uint8Array(await data.arrayBuffer()) : null };
    }));
    for (const { t, octeti } of lot) await pdf.copie(t, octeti);
  }

  // Trimis pe bucăți: dosarul cu multe copii depășește limita de mărime a răspunsurilor obișnuite.
  const octeti = await pdf.salveaza();
  let poz = 0;
  const flux = new ReadableStream<Uint8Array>({
    pull(c) {
      if (poz >= octeti.length) return c.close();
      c.enqueue(octeti.slice(poz, (poz += 262144)));
    },
  });
  return new Response(flux, {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="dosar-control-${f.cui}-${an}.pdf"`, "Cache-Control": "no-store" },
  });
}
