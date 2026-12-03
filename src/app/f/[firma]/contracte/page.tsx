import { contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { Card, Tabel, Titlu } from "@/components/ui";
import { FormContract } from "./form-contract";

export default async function Contracte({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb } = await contextFirma(firma);
  const azi = new Date().toISOString().slice(0, 10);
  const [{ data: contracte }, { data: colectori }, { data: puncte }, { data: coduri }, { data: autorizatii }] = await Promise.all([
    sb.from("contracte").select("*, colectori(denumire, cui), colectori_propusi(denumire, cui, validat_ca), puncte_lucru(denumire)").eq("firma_id", firma).order("data", { ascending: false }),
    sb.from("colectori").select("id, denumire, cui").order("denumire"),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma),
    sb.from("coduri_deseuri").select("cod, denumire, periculos").order("cod"),
    sb.from("autorizatii_colectori").select("colector_id, numar, valabil_pana_la"),
  ]);
  const autor = new Map<string, { numar: string; valabil_pana_la: string }>();
  for (const a of autorizatii ?? []) {
    const ex = autor.get(a.colector_id);
    if (!ex || a.valabil_pana_la > ex.valabil_pana_la) autor.set(a.colector_id, a);
  }
  type C = { id: string; tip: string; numar: string; data: string; valabil_pana_la: string | null; coduri_deseuri: string[]; colector_id: string | null;
    colectori: { denumire: string; cui: string } | null; colectori_propusi: { denumire: string; cui: string } | null; puncte_lucru: { denumire: string } | null };

  return (
    <>
      <Titlu titlu="Contracte și colectori" subtitlu="Contractul cu operatorul UAT și contractele separate cu alți colectori autorizați." />
      <div className="space-y-5">
        <Card titlu="Contractele firmei">
          {(contracte ?? []).length === 0 ? <p className="text-sm text-stone-600">Niciun contract încă.</p> : (
            <Tabel cap={["Colector", "Tip", "Contract", "Punct", "Autorizația colectorului"]}>
              {(contracte as unknown as C[]).map((c) => {
                const a = c.colector_id ? autor.get(c.colector_id) : undefined;
                return (
                  <tr key={c.id}>
                    <td className="px-2 py-2 font-medium">{c.colectori?.denumire ?? c.colectori_propusi?.denumire}
                      {!c.colectori && <span className="ml-2 rounded bg-amber-100 px-1 text-xs text-amber-900">în verificare</span>}</td>
                    <td className="px-2 py-2">{c.tip === "operator_uat" ? "Operator UAT" : `Separat: ${c.coduri_deseuri.join(", ")}`}</td>
                    <td className="px-2 py-2">nr. {c.numar} din {fData(c.data)}{c.valabil_pana_la && <span className="block text-xs text-stone-500">până la {fData(c.valabil_pana_la)}</span>}</td>
                    <td className="px-2 py-2">{c.puncte_lucru?.denumire ?? "Toate"}</td>
                    <td className="px-2 py-2">{a ? <span className={a.valabil_pana_la < azi ? "text-red-700" : ""}>nr. {a.numar}, valabilă până la {fData(a.valabil_pana_la)}</span> : <span className="text-amber-800">fără autorizație în registru</span>}</td>
                  </tr>
                );
              })}
            </Tabel>
          )}
        </Card>
        <Card titlu="Adaugă un contract">
          <FormContract firmaId={firma} colectori={colectori ?? []} puncte={puncte ?? []} coduri={coduri ?? []} />
        </Card>
      </div>
    </>
  );
}
