"use client";
import { useActionState, useState } from "react";
import { adaugaTomberoane } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

// Ridicări pe lună, ca în calculatorul declarației de impunere Murfatlar (HCL 98/19.08.2026); 0 = firma scrie numărul.
const FRECVENTE: [string, number][] = [
  ["Lunar (1x)", 1], ["La 2 săptămâni (2,15x)", 2.15], ["Săptămânal (4,33x)", 4.33],
  ["De 2 ori pe săptămână (8,66x)", 8.66], ["Aproape zilnic (30,31x)", 30.31], ["Altă frecvență", 0],
];

function ridicariPropuse(f: string) {
  const n = FRECVENTE.find(([x]) => x === f)?.[1] ?? 0;
  return n ? String(n).replace(".", ",") : "";
}

export function FormTomberoane(p: {
  firmaId: string;
  luna: string;
  puncte: { id: string; denumire: string }[];
  tarife: { id: string; nume: string }[];
}) {
  const [stare, actiune, inLucru] = useActionState(adaugaTomberoane.bind(null, p.firmaId), {});
  const [luna, setLuna] = useState(p.luna);
  const [frecventa, setFrecventa] = useState(FRECVENTE[0][0]);
  const [ridicari, setRidicari] = useState(() => ridicariPropuse(FRECVENTE[0][0]));
  const propune = (f: string) => setRidicari(ridicariPropuse(f));
  return (
    <form action={actiune} className="grid gap-4 md:grid-cols-3">
      <Camp eticheta="Luna"><input name="luna" type="month" required value={luna} onChange={(e) => setLuna(e.target.value)} className={inputCls} /></Camp>
      <Camp eticheta="Punct de lucru">
        <select name="punct_lucru_id" required className={inputCls} defaultValue={p.puncte[0]?.id}>
          {p.puncte.map((x) => <option key={x.id} value={x.id}>{x.denumire}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Tipul de deșeu (cu tariful firmei)">
        <select name="tarif_id" required className={inputCls} defaultValue="">
          <option value="" disabled>Alege</option>
          {p.tarife.map((t) => <option key={t.id} value={t.id}>{t.nume}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Container (litri)">
        <input name="volum_l" list="volume" required inputMode="numeric" defaultValue="240" className={inputCls} />
        <datalist id="volume">{[120, 240, 660, 1100].map((v) => <option key={v} value={v} />)}</datalist>
      </Camp>
      <Camp eticheta="Câte containere"><input name="nr_containere" required inputMode="numeric" defaultValue="1" className={inputCls} /></Camp>
      <Camp eticheta="Frecvența de ridicare">
        <select name="frecventa" value={frecventa} onChange={(e) => { setFrecventa(e.target.value); propune(e.target.value); }} className={inputCls}>
          {FRECVENTE.map(([n]) => <option key={n} value={n}>{n}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Ridicări pe lună" ajutor="Se propune din frecvență; corectează dacă au fost altfel.">
        <input name="nr_ridicari" required inputMode="decimal" value={ridicari} onChange={(e) => setRidicari(e.target.value)} className={inputCls} />
      </Camp>
      <label className="flex items-start gap-2 text-sm md:col-span-3">
        <input type="checkbox" name="separare_incorecta" className="mt-1" />
        <span>Separare incorectă constatată în această lună, pe acest tip de deșeu (taxa e de 2 ori tariful)</span>
      </label>
      <div className="space-y-3 md:col-span-3">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>Adaugă</Buton>
      </div>
    </form>
  );
}
