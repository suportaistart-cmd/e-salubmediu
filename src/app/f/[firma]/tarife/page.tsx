import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { data as fData, kg, lei } from "@/lib/format";
import { Card, Tabel, Titlu } from "@/components/ui";
import { FormTarif } from "./form-tarif";
import { stergeTarif } from "./actions";

const numeTip: Record<string, string> = { reziduale: "Reziduale", reciclabile: "Reciclabile", biodegradabile: "Biodegradabile" };

export default async function Tarife({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string }> }) {
  const { firma } = await params;
  const an = Number((await searchParams).an) || new Date().getFullYear();
  const { sb } = await contextFirma(firma);
  const [{ data: tarife }, { data: puncte }, { data: coduri }, { data: costuri }] = await Promise.all([
    sb.from("tarife_firma").select("*, puncte_lucru(denumire)").eq("firma_id", firma).order("categorie", { nullsFirst: false }).order("valabil_de_la", { ascending: false }),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma),
    sb.from("coduri_deseuri").select("cod, denumire, periculos").order("cod"),
    sb.rpc("costuri_tarife_firma", { p_firma: firma, p_an: an }),
  ]);
  type T = { id: string; categorie: string | null; denumire: string | null; coduri_deseuri: string[]; unitate: string; tarif: number;
    densitate_kg_m3: number | null; valabil_de_la: string; valabil_pana_la: string | null; sursa: string; document_id: string;
    puncte_lucru: { denumire: string } | null };
  const cost = new Map(((costuri ?? []) as { tarif_id: string; kg: number; suma: number }[]).map((c) => [c.tarif_id, c]));

  return (
    <>
      <Titlu titlu="Tarife" subtitlu="Tarifele firmei pe fiecare tip de deșeu, din contractul sau factura ei. Platforma doar calculează cu ele." />
      <div className="space-y-5">
        <Card titlu="Tarifele firmei">
          {(tarife ?? []).length === 0 ? (
            <p className="text-sm text-stone-600">Niciun tarif încă. Până îl introduci, declarația folosește tariful UAT-ului.</p>
          ) : (
            <Tabel cap={["Tip de deșeu", "Tarif", "Densitate", "Punct", "Valabil", "Document", `Cost ${an}`, ""]}>
              {(tarife as unknown as T[]).map((t) => {
                const c = cost.get(t.id);
                return (
                  <tr key={t.id}>
                    <td className="px-2 py-2 font-medium">{t.categorie ? numeTip[t.categorie] : t.denumire}
                      {!t.categorie && <span className="block text-xs text-stone-500">{t.coduri_deseuri.join(", ")}</span>}</td>
                    <td className="px-2 py-2 tabular-nums">{lei(t.tarif)}/{t.unitate === "tona" ? "t" : "m³"}</td>
                    <td className="px-2 py-2 tabular-nums">{t.densitate_kg_m3
                      ? <>{Number(t.densitate_kg_m3).toLocaleString("ro-RO")} kg/m³</>
                      : <span className="text-stone-500">{t.categorie ? "a UAT-ului" : "a codului"}</span>}</td>
                    <td className="px-2 py-2">{t.puncte_lucru?.denumire ?? "Toate"}</td>
                    <td className="px-2 py-2">din {fData(t.valabil_de_la)}{t.valabil_pana_la && <span className="block text-xs text-stone-500">până la {fData(t.valabil_pana_la)}</span>}</td>
                    <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${t.document_id}`}>{t.sursa}</Link></td>
                    <td className="px-2 py-2 tabular-nums">{t.categorie ? <span className="text-stone-500">în declarație</span> : c ? <>{lei(c.suma)}<span className="block text-xs text-stone-500">{kg(c.kg)} predate</span></> : "—"}</td>
                    <td className="px-2 py-2"><form action={stergeTarif.bind(null, firma, t.id)}><button className="text-xs text-red-700 underline">Șterge</button></form></td>
                  </tr>
                );
              })}
            </Tabel>
          )}
          <p className="mt-2 text-xs text-stone-500">Costul unui alt tip de deșeu = predările documentate pe codurile lui în {an} × tarif (lei/m³: kg / densitate). Tarife fără TVA.</p>
        </Card>
        <Card titlu="Adaugă un tarif">
          <FormTarif firmaId={firma} puncte={puncte ?? []} coduri={coduri ?? []} />
        </Card>
      </div>
    </>
  );
}
