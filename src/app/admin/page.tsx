import { notFound } from "next/navigation";
import { utilizatorCurent } from "@/lib/supabase/server";
import { data as fData, lei } from "@/lib/format";
import { Card, Tabel, Titlu } from "@/components/ui";
import { FormColector, FormSablon } from "./forms";
import { seteazaAbonament } from "./actions";

export default async function Admin() {
  const { sb, user } = await utilizatorCurent();
  const { data: eu } = await sb.from("utilizatori").select("este_admin_platforma").eq("id", user!.id).single();
  if (!eu?.este_admin_platforma) notFound();
  const [{ data: uaturi }, { data: sabloane }, { data: colectori }, { data: propusi }, { data: firme }] = await Promise.all([
    sb.from("uat").select("id, denumire").order("denumire"),
    sb.from("sabloane_uat").select("*, uat(denumire)").order("valabil_de_la", { ascending: false }),
    sb.from("colectori").select("id, cui, denumire, este_operator_uat, autorizatii_colectori(numar, valabil_pana_la)").order("denumire"),
    sb.from("colectori_propusi").select("*").is("validat_ca", null),
    sb.from("firme").select("id, denumire, cui, stare_abonament, abonament_pana_la").order("creat_la", { ascending: false }),
  ]);
  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8">
      <Titlu titlu="Administrare platformă" subtitlu="Regulile UAT-urilor, registrul colectorilor și abonamentele." />
      <Card titlu="Regulile UAT (HCL)">
        <Tabel cap={["UAT", "Valabil", "HCL", "Tarif", "Multiplicator", "Firme cu contract", "Verificat"]}>
          {(sabloane ?? []).map((s) => (
            <tr key={s.id}><td className="px-2 py-2">{s.uat?.denumire}</td><td className="px-2 py-2">{fData(s.valabil_de_la)} – {s.valabil_pana_la ? fData(s.valabil_pana_la) : "…"}</td>
              <td className="px-2 py-2">{s.hcl_numar ? `${s.hcl_numar}/${fData(s.hcl_data)}` : "—"}</td><td className="px-2 py-2">{lei(s.tarif)}/{s.unitate_tarif === "tona" ? "t" : "m³"}</td>
              <td className="px-2 py-2">{s.multiplicator_fara_contract}</td><td className="px-2 py-2">{s.se_aplica_firmelor_cu_contract ? "plătesc" : "nu plătesc"}</td><td className="px-2 py-2">{s.verificat ? "da" : "nu"}</td></tr>
          ))}
        </Tabel>
        <div className="mt-4"><FormSablon uaturi={uaturi ?? []} /></div>
      </Card>
      {(propusi ?? []).length > 0 && (
        <Card titlu="Colectori propuși de firme (de validat)">
          {(propusi ?? []).map((p) => <div key={p.id} className="mb-4 rounded-lg border border-amber-200 p-3"><FormColector propus={p} /></div>)}
        </Card>
      )}
      <Card titlu="Registrul colectorilor">
        <Tabel cap={["Colector", "CUI", "Autorizații"]}>
          {(colectori ?? []).map((c) => (
            <tr key={c.id}><td className="px-2 py-2">{c.denumire}{c.este_operator_uat && <span className="ml-2 text-xs text-green-800">operator UAT</span>}</td><td className="px-2 py-2">{c.cui}</td>
              <td className="px-2 py-2">{(c.autorizatii_colectori ?? []).map((a: { numar: string; valabil_pana_la: string }) => `${a.numar} (până la ${fData(a.valabil_pana_la)})`).join("; ") || "—"}</td></tr>
          ))}
        </Tabel>
        <div className="mt-4"><FormColector /></div>
      </Card>
      <Card titlu="Abonamente">
        <Tabel cap={["Firma", "Stare", "Până la", ""]}>
          {(firme ?? []).map((f) => (
            <tr key={f.id}><td className="px-2 py-2">{f.denumire} <span className="text-xs text-stone-500">CUI {f.cui}</span></td>
              <td className="px-2 py-2" colSpan={3}>
                <form action={seteazaAbonament.bind(null, f.id)} className="flex flex-wrap items-center gap-2">
                  <select name="stare" defaultValue={f.stare_abonament} className="rounded border border-stone-300 px-2 py-1">
                    <option value="proba">probă</option><option value="activ">activ</option><option value="expirat">expirat</option><option value="inchis">închis</option>
                  </select>
                  <input name="pana_la" type="date" defaultValue={f.abonament_pana_la} className="rounded border border-stone-300 px-2 py-1" />
                  <button className="text-sm underline">Salvează</button>
                </form>
              </td></tr>
          ))}
        </Tabel>
      </Card>
    </main>
  );
}
