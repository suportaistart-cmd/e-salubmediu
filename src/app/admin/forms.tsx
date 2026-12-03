"use client";
import { useActionState } from "react";
import { adaugaColector, adaugaSablon } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

function R({ s }: { s: { eroare?: string; ok?: string } }) {
  return <>{s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}{s.ok && <Mesaj tip="ok">{s.ok}</Mesaj>}</>;
}

export function FormSablon({ uaturi }: { uaturi: { id: string; denumire: string }[] }) {
  const [s, a, l] = useActionState(adaugaSablon, {});
  return (
    <form action={a} className="grid gap-3 md:grid-cols-4">
      <Camp eticheta="UAT"><select name="uat_id" required className={inputCls}>{uaturi.map((u) => <option key={u.id} value={u.id}>{u.denumire}</option>)}</select></Camp>
      <Camp eticheta="Valabil de la"><input name="valabil_de_la" type="date" required className={inputCls} /></Camp>
      <Camp eticheta="Valabil până la"><input name="valabil_pana_la" type="date" className={inputCls} /></Camp>
      <Camp eticheta="HCL nr. / dată"><div className="flex gap-1"><input name="hcl_numar" className={inputCls} /><input name="hcl_data" type="date" className={inputCls} /></div></Camp>
      <Camp eticheta="Link HCL"><input name="hcl_link" className={inputCls} /></Camp>
      <Camp eticheta="Unitate tarif"><select name="unitate_tarif" className={inputCls}><option value="tona">lei/tonă</option><option value="m3">lei/m³</option></select></Camp>
      <Camp eticheta="Tarif (lei)"><input name="tarif" required inputMode="decimal" className={inputCls} /></Camp>
      <Camp eticheta="Multiplicator fără contract"><input name="multiplicator" defaultValue="1" inputMode="decimal" className={inputCls} /></Camp>
      <Camp eticheta="Densitate kg/m³" ajutor="Gol = tabelul de densități (reziduale 320)."><input name="densitate" inputMode="decimal" className={inputCls} /></Camp>
      <Camp eticheta="Baza de taxare"><select name="baza_taxare" className={inputCls}><option value="total">total</option><option value="rezidual">rezidual</option></select></Camp>
      <Camp eticheta="Declarația"><select name="periodicitate" className={inputCls}><option value="anual">anuală</option><option value="lunar">lunară</option></select></Camp>
      <Camp eticheta="Termen declarație"><input name="termen" placeholder="ex. 31 martie" className={inputCls} /></Camp>
      <Camp eticheta="Canal de depunere"><input name="canal" placeholder="registratură / e-mail / eTax" className={inputCls} /></Camp>
      <Camp eticheta="Sursa"><input name="sursa" className={inputCls} /></Camp>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="se_aplica" /> Taxa se aplică și firmelor cu contract</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verificat" /> Verificat în textul HCL</label>
      <div className="md:col-span-4 space-y-2"><R s={s} /><Buton disabled={l}>Salvează regulile UAT</Buton></div>
    </form>
  );
}

export function FormColector({ propus }: { propus?: { id: string; cui: string; denumire: string; autorizatie_numar: string | null; autorizatie_valabila_pana: string | null } }) {
  const [s, a, l] = useActionState(adaugaColector, {});
  return (
    <form action={a} className="grid gap-3 md:grid-cols-4">
      {propus && <input type="hidden" name="propus_id" value={propus.id} />}
      <Camp eticheta="CUI"><input name="cui" required defaultValue={propus?.cui} className={inputCls} /></Camp>
      <Camp eticheta="Denumire"><input name="denumire" required defaultValue={propus?.denumire} className={inputCls} /></Camp>
      <Camp eticheta="Adresă"><input name="adresa" className={inputCls} /></Camp>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="operator_uat" /> Operator de salubrizare UAT</label>
      <Camp eticheta="Autorizație nr."><input name="aut_numar" defaultValue={propus?.autorizatie_numar ?? ""} className={inputCls} /></Camp>
      <Camp eticheta="Emitent"><input name="aut_emitent" placeholder="APM Constanța" className={inputCls} /></Camp>
      <Camp eticheta="Valabilă până la"><input name="aut_valabil" type="date" defaultValue={propus?.autorizatie_valabila_pana ?? ""} className={inputCls} /></Camp>
      <Camp eticheta="Operații" ajutor="ex. R12 R13 D15"><input name="aut_operatii" className={inputCls} /></Camp>
      <Camp eticheta="Coduri autorizate" ajutor="Separate prin virgulă, ex. 20 03 01, 15 01 01"><textarea name="aut_coduri" rows={2} className={`${inputCls} md:col-span-4`} /></Camp>
      <div className="md:col-span-4 space-y-2"><R s={s} /><Buton disabled={l}>{propus ? "Validează și adaugă în registru" : "Salvează colectorul"}</Buton></div>
    </form>
  );
}
