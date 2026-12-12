import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg } from "@/lib/format";
import { Camp, Card, Mesaj, Tabel, Titlu, inputCls } from "@/components/ui";
import { FormActiune } from "@/components/form-actiune";
import { adaugaAprobare, adaugaCaracterizare } from "../actions";

export default async function Periculoase({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, gestioneaza } = await contextFirma(firma);
  const an = anCurent();
  const [{ data: situatie }, { data: coduri }, { data: puncte }, { data: caract }, { data: aprobari }, { data: colectori }, { data: predari }] = await Promise.all([
    sb.from("periculoase_an").select("*").eq("firma_id", firma).gte("an", an - 2).order("an", { ascending: false }),
    sb.from("coduri_deseuri").select("cod, denumire").eq("periculos", true).order("cod"),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma).eq("activ", true),
    sb.from("caracterizari_deseuri").select("*, puncte_lucru(denumire)").eq("firma_id", firma).order("data_analiza", { ascending: false }),
    sb.from("aprobari_transport").select("*").eq("firma_id", firma).order("data_emiterii", { ascending: false }),
    sb.from("colectori").select("id, denumire").order("denumire"),
    sb.from("predari").select("id, data, cod_deseu, cantitate_kg, expeditie_numar").eq("firma_id", firma).not("expeditie_numar", "is", null).order("data", { ascending: false }).limit(50),
  ]);
  return (
    <>
      <Titlu titlu="Deșeuri periculoase" subtitlu="Caracterizarea deșeului (OUG 92/2021, art. 8 alin. (4)) și transportul (HG 1061/2008): aprobarea APM peste 1 t/an și formularul de expediție la fiecare predare." />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/periculoase`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Card titlu="Situația pe an și cod">
          {(situatie ?? []).length === 0 ? <Mesaj>Nicio predare de deșeu periculos. Predările cu cod marcat cu * apar aici automat.</Mesaj> : (
            <Tabel cap={["An", "Cod", "Cantitate", "Categorie", "Caracterizare", "Predări fără aprobare"]}>
              {(situatie ?? []).map((r) => (
                <tr key={`${r.an}-${r.cod_deseu}`}>
                  <td className="px-2 py-2">{r.an}</td>
                  <td className="px-2 py-2 font-medium">{r.cod_deseu}*</td>
                  <td className="px-2 py-2">{kg(r.total_kg)}</td>
                  <td className="px-2 py-2">{r.peste_1t ? "peste 1 t/an: aprobare APM" : "sub 1 t/an: doar formularul"}</td>
                  <td className="px-2 py-2">{r.caracterizat ? "da" : <span className="text-red-700">lipsește</span>}</td>
                  <td className="px-2 py-2">{r.peste_1t && Number(r.fara_aprobare) > 0 ? <span className="text-red-700">{r.fara_aprobare}</span> : "—"}</td>
                </tr>
              ))}
            </Tabel>
          )}
        </Card>
        <Card titlu="Formulare de expediție (Anexa 2)">
          {(predari ?? []).length === 0 ? <Mesaj>Se generează singure la fiecare predare de deșeu periculos.</Mesaj> : (
            <ul className="grid gap-1 text-sm md:grid-cols-2">
              {(predari ?? []).map((p) => (
                <li key={p.id}><Link className="text-green-800 underline" href={`/f/${firma}/predari/${p.id}/expeditie`}>Nr. {p.expeditie_numar}/{fData(p.data)}</Link> · {p.cod_deseu}* · {kg(p.cantitate_kg)}</li>
              ))}
            </ul>
          )}
        </Card>
        <Card titlu="Caracterizări (buletine de analiză)">
          {(caract ?? []).length > 0 && (
            <Tabel cap={["Cod", "Punct", "Data", "Laborator", "Buletin"]}>
              {(caract ?? []).map((c) => (
                <tr key={c.id}>
                  <td className="px-2 py-2 font-medium">{c.cod_deseu}*</td><td className="px-2 py-2">{c.puncte_lucru?.denumire}</td>
                  <td className="px-2 py-2">{fData(c.data_analiza)}</td><td className="px-2 py-2">{c.laborator}{c.proprietati_hp && ` · ${c.proprietati_hp}`}</td>
                  <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${c.document_id}`}>nr. {c.numar_buletin}</Link></td>
                </tr>
              ))}
            </Tabel>
          )}
          <div className="mt-4">
            <FormActiune actiune={adaugaCaracterizare.bind(null, firma)} buton="Înregistrează caracterizarea">
              <Camp eticheta="Cod deșeu periculos"><select name="cod_deseu" required className={inputCls}>
                {(coduri ?? []).map((c) => <option key={c.cod} value={c.cod}>{c.cod}* {c.denumire}</option>)}</select></Camp>
              <Camp eticheta="Punct de lucru"><select name="punct_lucru_id" required className={inputCls}>
                {(puncte ?? []).map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}</select></Camp>
              <Camp eticheta="Data analizei"><input name="data_analiza" type="date" required className={inputCls} /></Camp>
              <Camp eticheta="Laboratorul"><input name="laborator" required className={inputCls} /></Camp>
              <Camp eticheta="Nr. buletin"><input name="numar_buletin" required className={inputCls} /></Camp>
              <Camp eticheta="Proprietăți periculoase (HP)" ajutor="Din buletin, de ex. HP14. Opțional."><input name="proprietati_hp" className={inputCls} /></Camp>
              <Camp eticheta="Buletinul (PDF sau poză)"><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
            </FormActiune>
          </div>
        </Card>
        <Card titlu="Aprobări de transport de la APM (Anexa 1)">
          {(aprobari ?? []).length > 0 && (
            <Tabel cap={["Nr.", "Destinatar", "Coduri", "Valabilă"]}>
              {(aprobari ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${a.document_id}`}>{a.numar}</Link></td>
                  <td className="px-2 py-2">{a.destinatar}</td><td className="px-2 py-2">{(a.coduri_deseuri as string[]).join(", ")}</td>
                  <td className="px-2 py-2">{fData(a.data_emiterii)} – {fData(a.valabil_pana_la)}</td>
                </tr>
              ))}
            </Tabel>
          )}
          {gestioneaza && (
            <div className="mt-4">
              <FormActiune actiune={adaugaAprobare.bind(null, firma)} buton="Înregistrează aprobarea">
                <Camp eticheta="Destinatarul" ajutor="Operatorul care primește deșeul."><input name="destinatar" required className={inputCls} /></Camp>
                <Camp eticheta="Din registrul platformei (opțional)"><select name="colector_id" className={inputCls} defaultValue="">
                  <option value="">—</option>{(colectori ?? []).map((c) => <option key={c.id} value={c.id}>{c.denumire}</option>)}</select></Camp>
                <Camp eticheta="Nr. aprobare"><input name="numar" required className={inputCls} /></Camp>
                <Camp eticheta="Data emiterii"><input name="data_emiterii" type="date" required className={inputCls} /></Camp>
                <Camp eticheta="Valabilă până la" ajutor="Cel mult 2 ani de la emitere (art. 5)."><input name="valabil_pana_la" type="date" required className={inputCls} /></Camp>
                <Camp eticheta="Aprobarea (PDF sau poză)"><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
                <div className="md:col-span-2">
                  <p className="mb-2 text-sm font-medium">Codurile din aprobare</p>
                  <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border border-stone-200 p-3 text-sm md:grid-cols-2">
                    {(coduri ?? []).map((c) => <label key={c.cod} className="flex gap-2"><input type="checkbox" name="coduri" value={c.cod} /><span><b>{c.cod}*</b> {c.denumire}</span></label>)}
                  </div>
                </div>
              </FormActiune>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
