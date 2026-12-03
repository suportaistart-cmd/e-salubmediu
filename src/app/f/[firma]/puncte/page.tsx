import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { FormPunct } from "./form-punct";

export default async function Puncte({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ nou?: string }> }) {
  const { firma } = await params;
  const { nou } = await searchParams;
  const { sb } = await contextFirma(firma);
  const [{ data: puncte }, { data: uaturi }, { data: profiluri }] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, adresa, cod_caen, zile_functionare_an, uat(denumire), profiluri_activitate(denumire)").eq("firma_id", firma).order("creat_la"),
    sb.from("uat").select("id, denumire, tip").eq("judet", "Constanța").order("denumire"),
    sb.from("profiluri_activitate").select("id, denumire, coduri_caen").order("denumire"),
  ]);
  type P = { id: string; denumire: string; adresa: string; cod_caen: string | null; zile_functionare_an: number; uat: { denumire: string } | null; profiluri_activitate: { denumire: string } | null };

  return (
    <>
      <Titlu titlu="Puncte de lucru" subtitlu="Fiecare punct de lucru are declarația lui, la UAT-ul unde se află." />
      {nou && <div className="mb-4"><Mesaj tip="ok">Firma a fost adăugată. Pasul următor: punctele de lucru.</Mesaj></div>}
      <div className="space-y-5">
        <Card titlu="Punctele firmei">
          {(puncte ?? []).length === 0 ? (
            <p className="text-sm text-stone-600">Niciun punct de lucru încă.</p>
          ) : (
            <Tabel cap={["Denumire", "Localitate", "Activitate", "Zile/an", ""]}>
              {(puncte as unknown as P[]).map((p) => (
                <tr key={p.id}>
                  <td className="px-2 py-2 font-medium">{p.denumire}<span className="block text-xs text-stone-500">{p.adresa}</span></td>
                  <td className="px-2 py-2">{p.uat?.denumire}</td>
                  <td className="px-2 py-2">{p.profiluri_activitate?.denumire ?? "—"} {p.cod_caen && <span className="text-xs text-stone-500">(CAEN {p.cod_caen})</span>}</td>
                  <td className="px-2 py-2">{p.zile_functionare_an}</td>
                  <td className="px-2 py-2 text-right"><Link className="text-green-800 underline" href={`/f/${firma}/puncte/${p.id}`}>Indicatori</Link></td>
                </tr>
              ))}
            </Tabel>
          )}
        </Card>
        <Card titlu="Adaugă un punct de lucru">
          <FormPunct firmaId={firma} uaturi={uaturi ?? []} profiluri={profiluri ?? []} />
        </Card>
      </div>
    </>
  );
}
