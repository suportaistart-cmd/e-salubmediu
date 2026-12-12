"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";
import { citesteDocument, configFirma, EroareAI, noteazaUtilizare } from "@/lib/ai";

type Stare = { eroare?: string; ok?: string; avertisment?: string };

export async function adaugaPredare(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  const contractId = String(form.get("contract_id"));
  const { data: contract } = await sb.from("contracte").select("id, colector_id, colector_propus_id").eq("id", contractId).single();
  if (!contract) return { eroare: "Alege contractul / colectorul." };
  const cod = String(form.get("cod_deseu"));
  const tipDoc = String(form.get("tip_document"));
  const nrDoc = String(form.get("numar_document")).trim();
  if (contract.colector_id) {
    const { data: folosit } = await sb.rpc("document_deja_folosit", { p_colector: contract.colector_id, p_tip: tipDoc, p_numar: nrDoc, p_cod: cod });
    if (folosit) return { eroare: "Acest document de predare este deja înregistrat. Un document se folosește o singură dată." };
  }
  const volum = Number(form.get("volum_litri") || 0) * Number(form.get("nr_recipiente") || 1);
  let cantitate = Number(form.get("cantitate_kg") || 0);
  let densitate: number | null = null;
  if (form.get("mod") === "volum") {
    const { data: d } = await sb.rpc("densitate_cod", { p_cod: cod });
    densitate = d as number | null;
    if (!densitate) return { eroare: "Nu există densitate pentru acest cod: introdu greutatea în kg." };
    cantitate = Math.round((volum / 1000) * densitate * 1000) / 1000;
  }
  if (!(cantitate > 0)) return { eroare: "Cantitatea trebuie să fie mai mare decât zero." };
  try {
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "document_predare");
    const { data, error } = await sb.from("predari").insert({
      firma_id: firmaId,
      punct_lucru_id: String(form.get("punct_lucru_id")),
      contract_id: contract.id,
      colector_id: contract.colector_id,
      colector_propus_id: contract.colector_propus_id,
      cod_deseu: cod,
      cantitate_kg: cantitate,
      volum_litri: form.get("mod") === "volum" ? volum : null,
      densitate_kg_m3: densitate,
      data: String(form.get("data")),
      tip_document: tipDoc,
      numar_document: nrDoc,
      mijloc_transport: String(form.get("mijloc_transport") || "AS"),
      document_id: documentId,
      introdus_de: user.id,
    }).select("avertisment, cantitate_kg").single();
    if (error) {
      if (error.code === "23505") return { eroare: "Acest document de predare este deja înregistrat." };
      return { eroare: error.message };
    }
    revalidatePath(`/f/${firmaId}/predari`);
    return { ok: `Predarea de ${Number(data.cantitate_kg).toLocaleString("ro-RO")} kg a fost salvată.`, avertisment: data.avertisment ?? undefined };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function stergePredare(firmaId: string, id: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("predari").delete().eq("id", id).eq("sursa", "document");
  revalidatePath(`/f/${firmaId}/predari`);
}


// Modulul Asistent AI: citește poza documentului și întoarce câmpurile găsite. Nu salvează nimic.
// Valorile trec prin aceleași verificări ca la completarea manuală; firma le vede și apasă „Salvează”.
export type Precompletare = {
  contract_id?: string;
  cod_deseu?: string;
  cantitate_kg?: number;
  data?: string;
  tip_document?: string;
  numar_document?: string;
};
export type RezultatCitire = { campuri?: Precompletare; necitite?: string[]; atentie?: string[]; eroare?: string };

const cifre = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
const nume = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b(s\.?c\.?|s\.?r\.?l\.?|s\.?a\.?)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export async function citesteDocumentPredare(firmaId: string, form: FormData): Promise<RezultatCitire> {
  const { sb } = await contextFirma(firmaId);
  const fisier = form.get("document");
  if (!(fisier instanceof File) || fisier.size === 0) return { eroare: "Alege poza documentului." };
  let c;
  try {
    const cfg = await configFirma(sb, firmaId);
    if (!cfg) return { eroare: "Modulul Asistent AI nu este activ. Completează câmpurile manual." };
    await noteazaUtilizare(sb, firmaId, "citire_document");
    c = await citesteDocument(cfg, fisier);
  } catch (e) {
    return { eroare: `${e instanceof EroareAI ? e.message : "Documentul nu a putut fi citit."} Completează câmpurile manual.` };
  }

  const campuri: Precompletare = {};
  const atentie: string[] = [];
  if (c.tip_document) campuri.tip_document = c.tip_document;
  if (c.numar_document) campuri.numar_document = c.numar_document;

  const azi = new Date().toISOString().slice(0, 10);
  if (c.data && /^\d{4}-\d{2}-\d{2}$/.test(c.data) && !Number.isNaN(Date.parse(c.data))) {
    if (c.data > azi) atentie.push(`Data citită (${c.data}) e în viitor: verific-o pe document.`);
    else campuri.data = c.data;
  }

  if (c.cod_deseu) {
    const d = cifre(c.cod_deseu);
    if (d.length === 6) {
      const cod = `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 6)}`;
      const { data: gasit } = await sb.from("coduri_deseuri").select("cod").eq("cod", cod).maybeSingle();
      if (gasit) campuri.cod_deseu = gasit.cod;
      else atentie.push(`Codul citit (${c.cod_deseu}) nu există în lista HG 856/2002.`);
    }
  }

  if (c.cantitate != null) campuri.cantitate_kg = Math.round((c.unitate === "t" ? c.cantitate * 1000 : c.cantitate) * 1000) / 1000;

  // Colectorul: întâi după CUI, apoi după denumire, doar între contractele firmei.
  const { data: contracte } = await sb.from("contracte")
    .select("id, colector_id, coduri_deseuri, colectori(cui, denumire), colectori_propusi(cui, denumire)").eq("firma_id", firmaId);
  type Ctr = { id: string; colector_id: string | null; coduri_deseuri: string[]; colectori: { cui: string; denumire: string } | null; colectori_propusi: { cui: string; denumire: string } | null };
  const lista = (contracte ?? []) as unknown as Ctr[];
  const cui = cifre(c.colector_cui);
  let potrivite = cui ? lista.filter((k) => cifre(k.colectori?.cui ?? k.colectori_propusi?.cui) === cui) : [];
  if (potrivite.length === 0 && c.colector_denumire) {
    const n = nume(c.colector_denumire);
    potrivite = n ? lista.filter((k) => { const m = nume(k.colectori?.denumire ?? k.colectori_propusi?.denumire); return m && (m.includes(n) || n.includes(m)); }) : [];
  }
  const contract = potrivite.find((k) => campuri.cod_deseu && k.coduri_deseuri?.includes(campuri.cod_deseu)) ?? potrivite[0];
  if (contract) campuri.contract_id = contract.id;
  else if (c.colector_cui || c.colector_denumire)
    atentie.push(`Colectorul de pe document (${[c.colector_denumire, c.colector_cui && `CUI ${c.colector_cui}`].filter(Boolean).join(", ")}) nu are contract cu firma în platformă.`);

  if (contract?.colector_id && campuri.tip_document && campuri.numar_document && campuri.cod_deseu) {
    const { data: folosit } = await sb.rpc("document_deja_folosit", { p_colector: contract.colector_id, p_tip: campuri.tip_document, p_numar: campuri.numar_document, p_cod: campuri.cod_deseu });
    if (folosit) atentie.push("Acest document este deja înregistrat. Un document se folosește o singură dată.");
  }

  const etichete: Record<keyof Precompletare, string> = {
    contract_id: "colectorul", cod_deseu: "codul deșeului", cantitate_kg: "cantitatea", data: "data", tip_document: "tipul documentului", numar_document: "numărul documentului",
  };
  const necitite = (Object.keys(etichete) as (keyof Precompletare)[]).filter((k) => campuri[k] == null).map((k) => etichete[k]);
  return { campuri, necitite, atentie };
}
