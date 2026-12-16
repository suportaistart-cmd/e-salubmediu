"use client";
import { useActionState, useState } from "react";
import { adaugaTarif } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

export function FormTarif(p: {
  firmaId: string;
  puncte: { id: string; denumire: string }[];
  coduri: { cod: string; denumire: string; periculos: boolean }[];
}) {
  const [stare, actiune, inLucru] = useActionState(adaugaTarif.bind(null, p.firmaId), {});
  const [tip, setTip] = useState("reziduale");
  return (
    <form action={actiune} className="grid gap-4 md:grid-cols-2">
      <Camp eticheta="Tipul de deșeu" ajutor="Categoriile de taxă din HAG 34 ADI Dobrogea: reciclabile și reziduale inclusiv biodeșeuri. „Alt tip” e pentru orice deșeu predat altui colector, pe codurile lui.">
        <select name="tip" value={tip} onChange={(e) => setTip(e.target.value)} className={inputCls}>
          <option value="reziduale">Reziduale, inclusiv biodeșeuri</option>
          <option value="reciclabile">Reciclabile (hârtie, metal, plastic, sticlă)</option>
          <option value="biodegradabile">Biodeșeuri, doar dacă au tarif separat</option>
          <option value="alt">Alt tip de deșeu (îl adaug eu)</option>
        </select>
      </Camp>
      <Camp eticheta="Punct de lucru" ajutor="Lasă „Toate” dacă tariful e același pe toată firma.">
        <select name="punct_lucru_id" className={inputCls} defaultValue="">
          <option value="">Toate punctele de lucru</option>
          {p.puncte.map((x) => <option key={x.id} value={x.id}>{x.denumire}</option>)}
        </select>
      </Camp>
      {tip === "alt" && (
        <div className="space-y-3 md:col-span-2">
          <Camp eticheta="Denumirea tipului de deșeu"><input name="denumire" required placeholder="ex. Uleiuri uzate" className={inputCls} /></Camp>
          <div>
            <p className="mb-2 text-sm font-medium">Codurile de deșeu</p>
            <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-stone-200 p-3 text-sm md:grid-cols-2">
              {p.coduri.map((c) => (
                <label key={c.cod} className="flex gap-2"><input type="checkbox" name="coduri" value={c.cod} /> <span><b>{c.cod}{c.periculos && "*"}</b> {c.denumire}</span></label>
              ))}
            </div>
          </div>
        </div>
      )}
      <Camp eticheta="Tarif (lei, fără TVA)"><input name="tarif" required inputMode="decimal" className={inputCls} /></Camp>
      <Camp eticheta="Unitate">
        <select name="unitate" className={inputCls} defaultValue="m3">
          <option value="m3">lei/m³</option>
          <option value="tona">lei/tonă</option>
        </select>
      </Camp>
      {tip === "alt" ? (
        <Camp eticheta="Densitate (kg/m³)" ajutor="Pentru tariful în lei/m³. Gol = densitatea codului de deșeu din platformă.">
          <input name="densitate" inputMode="decimal" className={inputCls} />
        </Camp>
      ) : (
        <p className="self-end text-xs text-stone-500">Densitatea fracției rămâne cea a UAT-ului (SMID): reziduale 350, reciclabile 150, bio 350 kg/m³ la ADI Dobrogea în 2027 (HAG 34).</p>
      )}
      <Camp eticheta="Documentul" ajutor="ex. Contract nr. 12/05.01.2027 sau Factura nr. 345/31.01.2027">
        <input name="sursa" required className={inputCls} />
      </Camp>
      <Camp eticheta="Valabil de la"><input name="valabil_de_la" type="date" required className={inputCls} /></Camp>
      <Camp eticheta="Valabil până la" ajutor="Gol dacă nu are termen."><input name="valabil_pana_la" type="date" className={inputCls} /></Camp>
      <Camp eticheta="Contractul sau factura (PDF sau poză)"><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
      <div className="space-y-3 md:col-span-2">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>Salvează tariful</Buton>
      </div>
    </form>
  );
}
