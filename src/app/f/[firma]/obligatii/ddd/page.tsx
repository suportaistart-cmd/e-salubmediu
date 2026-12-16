import { contextFirma } from "@/lib/firma";
import { data as fData, dupaZile } from "@/lib/format";
import { Camp, Card, Mesaj, Tabel, Titlu, inputCls } from "@/components/ui";
import { FormActiune } from "@/components/form-actiune";
import { adaugaDdd, profilAlimentar } from "../actions";
import Link from "next/link";

const OP: Record<string, string> = { dezinsectie: "Dezinsecție", deratizare: "Deratizare", dezinfectie: "Dezinfecție" };

export default async function Ddd({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, gestioneaza } = await contextFirma(firma);
  const azi = dupaZile(0);
  const [{ data: puncte }, { data: scad }, { data: lucrari }] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, profil_alimentar").eq("firma_id", firma).eq("activ", true).order("denumire"),
    sb.from("ddd_scadente").select("*").eq("firma_id", firma),
    sb.from("lucrari_ddd").select("*, puncte_lucru(denumire)").eq("firma_id", firma).order("data", { ascending: false }),
  ]);
  return (
    <>
      <Titlu titlu="Dezinsecție și deratizare (DDD)"
        subtitlu="Regulamentul-cadru ANRSC, art. 105, 106, 109. Lucrarea o face orice operator licențiat ANRSC; dovada e procesul-verbal." />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/ddd`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Card titlu="Termene pe puncte de lucru">
          <Tabel cap={["Punct de lucru", "Profil", "Dezinsecție", "Deratizare"]}>
            {(puncte ?? []).map((p) => {
              const c = (op: string) => {
                const r = (scad ?? []).find((x) => x.punct_lucru_id === p.id && x.operatie === op);
                if (!r?.ultima) return <span className="text-amber-800">nicio lucrare (la {r?.luni_interval} luni)</span>;
                return <span className={r.urmatoarea < azi ? "text-red-700" : ""}>ultima {fData(r.ultima)}, următoarea până la {fData(r.urmatoarea)}</span>;
              };
              return (
                <tr key={p.id}>
                  <td className="px-2 py-2 font-medium">{p.denumire}</td>
                  <td className="px-2 py-2">
                    {p.profil_alimentar ? "alimentar" : "nealimentar"}
                    {gestioneaza && <form className="inline" action={profilAlimentar.bind(null, firma, p.id, !p.profil_alimentar)}>
                      <button className="ml-2 text-xs text-green-800 underline" type="submit">schimbă</button></form>}
                  </td>
                  <td className="px-2 py-2">{c("dezinsectie")}</td>
                  <td className="px-2 py-2">{c("deratizare")}</td>
                </tr>
              );
            })}
          </Tabel>
          <p className="mt-3 text-xs text-stone-500">Dezinsecție: trimestrial (lunar la profil alimentar). Deratizare: o dată pe semestru (trimestrial la profil alimentar). Dezinfecția se face doar la cerere.</p>
        </Card>
        <Card titlu="Adaugă un proces-verbal">
          <FormActiune actiune={adaugaDdd.bind(null, firma)} buton="Înregistrează">
            <Camp eticheta="Punct de lucru"><select name="punct_lucru_id" required className={inputCls}>
              {(puncte ?? []).map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}</select></Camp>
            <Camp eticheta="Data lucrării"><input name="data" type="date" required className={inputCls} /></Camp>
            <div className="text-sm md:col-span-2"><span className="font-medium">Ce s-a făcut</span>
              <div className="mt-1 flex gap-4">{Object.entries(OP).map(([k, v]) => <label key={k} className="flex gap-2"><input type="checkbox" name="operatii" value={k} />{v}</label>)}</div></div>
            <Camp eticheta="Operatorul DDD"><input name="operator_denumire" required className={inputCls} /></Camp>
            <Camp eticheta="CUI operator"><input name="operator_cui" required className={inputCls} /></Camp>
            <Camp eticheta="Licența ANRSC (număr)"><input name="licenta_anrsc" required className={inputCls} /></Camp>
            <Camp eticheta="Licența e valabilă până la" ajutor="Lucrarea făcută după expirarea licenței nu e primită."><input name="licenta_valabila_pana" type="date" required className={inputCls} /></Camp>
            <Camp eticheta="Nr. proces-verbal"><input name="numar_proces_verbal" required className={inputCls} /></Camp>
            <Camp eticheta="Procesul-verbal (PDF sau poză)"><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
          </FormActiune>
        </Card>
        <Card titlu="Lucrări înregistrate">
          {(lucrari ?? []).length === 0 ? <Mesaj>Nicio lucrare încă.</Mesaj> : (
            <Tabel cap={["Data", "Punct", "Lucrări", "Operator", "Proces-verbal"]}>
              {(lucrari ?? []).map((l) => (
                <tr key={l.id}>
                  <td className="px-2 py-2">{fData(l.data)}</td>
                  <td className="px-2 py-2">{l.puncte_lucru?.denumire}</td>
                  <td className="px-2 py-2">{(l.operatii as string[]).map((o) => OP[o]).join(", ")}</td>
                  <td className="px-2 py-2">{l.operator_denumire} (CUI {l.operator_cui}), licența {l.licenta_anrsc}</td>
                  <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${l.document_id}`}>nr. {l.numar_proces_verbal}</Link></td>
                </tr>
              ))}
            </Tabel>
          )}
        </Card>
      </div>
    </>
  );
}
