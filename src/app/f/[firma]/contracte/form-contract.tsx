"use client";
import { useActionState, useState } from "react";
import { adaugaContract } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

export function FormContract(p: {
  firmaId: string;
  colectori: { id: string; denumire: string; cui: string }[];
  puncte: { id: string; denumire: string }[];
  coduri: { cod: string; denumire: string; periculos: boolean }[];
}) {
  const [stare, actiune, inLucru] = useActionState(adaugaContract.bind(null, p.firmaId), {});
  const [tip, setTip] = useState("operator_uat");
  const [colector, setColector] = useState("");
  return (
    <form action={actiune} className="grid gap-4 md:grid-cols-2">
      <Camp eticheta="Tip de contract" ajutor="Contractul separat acoperă un anumit deșeu predat altui operator; acel cod nu intră în declarația către UAT.">
        <select name="tip" value={tip} onChange={(e) => setTip(e.target.value)} className={inputCls}>
          <option value="operator_uat">Cu operatorul de salubrizare al UAT-ului</option>
          <option value="colector_separat">Contract separat cu alt colector autorizat</option>
        </select>
      </Camp>
      <Camp eticheta="Punct de lucru" ajutor="Lasă „Toate” dacă contractul acoperă toată firma.">
        <select name="punct_lucru_id" className={inputCls} defaultValue="">
          <option value="">Toate punctele de lucru</option>
          {p.puncte.map((x) => <option key={x.id} value={x.id}>{x.denumire}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Operator / colector" ajutor="Caută în registrul platformei. Dacă lipsește, alege „Nu e în listă” și îl verificăm noi.">
        <select name="colector_id" value={colector} onChange={(e) => setColector(e.target.value)} required className={inputCls}>
          <option value="" disabled>Alege</option>
          {p.colectori.map((c) => <option key={c.id} value={c.id}>{c.denumire} (CUI {c.cui})</option>)}
          <option value="nou">Nu e în listă: îl adaug eu</option>
        </select>
      </Camp>
      {colector === "nou" && (
        <div className="grid gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 md:col-span-2 md:grid-cols-4">
          <input name="nou_cui" placeholder="CUI colector" required className={inputCls} />
          <input name="nou_denumire" placeholder="Denumire" required className={inputCls} />
          <input name="nou_autorizatie" placeholder="Nr. autorizație de mediu" className={inputCls} />
          <input name="nou_valabila" type="date" title="Autorizația e valabilă până la" className={inputCls} />
          <label className="text-sm md:col-span-4">Autorizația de mediu (PDF sau poză)
            <input name="nou_autorizatie_doc" type="file" accept="image/*,application/pdf" className="mt-1 block w-full text-sm" /></label>
          <p className="text-xs text-amber-900 md:col-span-4">Colectorul intră direct în listă. Fără autorizație valabilă pe codul predat, predarea rămâne la „rezidual”.</p>
        </div>
      )}
      <Camp eticheta="Număr contract"><input name="numar" required className={inputCls} /></Camp>
      <Camp eticheta="Data contractului"><input name="data" type="date" required className={inputCls} /></Camp>
      <Camp eticheta="Valabil până la" ajutor="Gol dacă e pe durată nedeterminată."><input name="valabil_pana_la" type="date" className={inputCls} /></Camp>
      <Camp eticheta="Contractul (PDF sau poză)"><input name="document" type="file" accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
      {tip === "colector_separat" && (
        <div className="md:col-span-2">
          <p className="mb-2 text-sm font-medium">Codurile de deșeuri din contract</p>
          <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-stone-200 p-3 text-sm md:grid-cols-2">
            {p.coduri.filter((c) => c.cod !== "20 03 01").map((c) => (
              <label key={c.cod} className="flex gap-2"><input type="checkbox" name="coduri" value={c.cod} /> <span><b>{c.cod}{c.periculos && "*"}</b> {c.denumire}</span></label>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-3 md:col-span-2">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>Adaugă contractul</Buton>
      </div>
    </form>
  );
}
