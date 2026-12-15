"use client";
import { useActionState, useState } from "react";
import { actualizeazaPunct, salveazaIncadrare, salveazaIndicator } from "../actions";
import { Buton, Mesaj, inputCls } from "@/components/ui";

export function FormIndicator(p: {
  firmaId: string; punctId: string; an: number; indicatorId: string; denumire: string; unitate: string;
  dovada: string; valoare: number | null; areDocument: boolean; norma: number | null; sursaNorma: string; zile: number;
}) {
  const [stare, actiune, inLucru] = useActionState(salveazaIndicator.bind(null, p.firmaId, p.punctId), {});
  return (
    <form action={actiune} className="grid items-end gap-3 border-b border-stone-100 py-4 md:grid-cols-[1.4fr_1fr_1.4fr_auto]">
      <input type="hidden" name="an" value={p.an} />
      <input type="hidden" name="indicator_id" value={p.indicatorId} />
      <div className="text-sm">
        <div className="font-medium">{p.denumire}</div>
        <div className="text-xs text-stone-500">
          Normă: {p.norma ?? "—"} kg/zi pe {p.unitate} ({p.sursaNorma})
          {p.valoare != null && p.norma != null && <> · ≈ {Math.round(p.valoare * p.norma * p.zile).toLocaleString("ro-RO")} kg/an</>}
        </div>
      </div>
      <label className="text-sm">
        <span className="text-xs text-stone-500">Valoare ({p.unitate})</span>
        <input name="valoare" type="number" step="0.01" min={0} required defaultValue={p.valoare ?? ""} className={inputCls} />
      </label>
      <label className="text-sm">
        <span className="text-xs text-stone-500">Dovada: {p.dovada} {p.areDocument && "✓ încărcată"}</span>
        <input name="document" type="file" accept="image/*,application/pdf" className="block w-full text-xs" />
      </label>
      <div className="flex flex-col gap-1">
        <Buton type="submit" disabled={inLucru}>Salvează</Buton>
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <span className="text-xs text-green-800">{stare.ok}</span>}
      </div>
    </form>
  );
}

export function FormProfil(p: { firmaId: string; punctId: string; profilId: string | null; caen: string | null; zile: number; sezonier: boolean; tomberonReziduale: number; tomberonReciclabile: number; tomberonBio: number; profiluri: { id: string; denumire: string }[] }) {
  const [stare, actiune, inLucru] = useActionState(actualizeazaPunct.bind(null, p.firmaId, p.punctId), {});
  return (
    <form action={actiune} className="grid items-end gap-3 md:grid-cols-[2fr_1fr_1fr_auto_auto]">
      <label className="text-sm"><span className="text-xs text-stone-500">Profil de activitate</span>
        <select name="profil_id" defaultValue={p.profilId ?? ""} className={inputCls}>
          {p.profiluri.map((x) => <option key={x.id} value={x.id}>{x.denumire}</option>)}
        </select>
      </label>
      <label className="text-sm"><span className="text-xs text-stone-500">Cod CAEN</span>
        <input name="cod_caen" defaultValue={p.caen ?? ""} className={inputCls} />
      </label>
      <label className="text-sm"><span className="text-xs text-stone-500">Zile de funcționare/an</span>
        <input name="zile" type="number" min={1} max={366} defaultValue={p.zile} className={inputCls} />
      </label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="sezonier" defaultChecked={p.sezonier} /> Sezonier</label>
      {([["tomberon_reziduale_l", "Tomberon reziduale", p.tomberonReziduale], ["tomberon_reciclabile_l", "Tomberon reciclabile", p.tomberonReciclabile], ["tomberon_bio_l", "Tomberon biodegradabile", p.tomberonBio]] as const).map(([nume, eticheta, val]) => (
        <label key={nume} className="text-sm"><span className="text-xs text-stone-500">{eticheta}</span>
          <select name={nume} defaultValue={val} className={inputCls}>
            <option value={120}>pubelă 120 l</option><option value={240}>pubelă 240 l</option>
            <option value={660}>container 660 l</option><option value={1100}>container 1,1 m³</option>
          </select>
        </label>
      ))}
      <div>
        <Buton type="submit" variant="secundar" disabled={inLucru}>Salvează</Buton>
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <span className="ml-2 text-xs text-green-800">{stare.ok}</span>}
      </div>
    </form>
  );
}

export function FormIncadrare(p: {
  firmaId: string; punctId: string; activitate: string | null; valoare: number | null; mp: number | null; angajati: number | null;
  grupuri: { grup: string; activitate: string; indicator: string | null }[];
}) {
  const [stare, actiune, inLucru] = useActionState(salveazaIncadrare.bind(null, p.firmaId, p.punctId), {});
  const [grup, setGrup] = useState(p.activitate ?? "");
  const indicator = p.grupuri.find((g) => g.grup === grup)?.indicator;
  return (
    <form action={actiune} className="grid items-end gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <label className="text-sm"><span className="text-xs text-stone-500">Activitatea (Anexa 5 ADI)</span>
        <select name="activitate_adi" value={grup} onChange={(e) => setGrup(e.target.value)} className={inputCls}>
          <option value="">Alege</option>
          {p.grupuri.map((g) => <option key={g.grup} value={g.grup}>{g.activitate}</option>)}
        </select>
      </label>
      <label className="text-sm"><span className="text-xs text-stone-500">{indicator ? `Număr ${indicator}` : "Indicator (nu e cazul)"}</span>
        <input name="valoare_activitate" type="number" step="0.01" min={0} defaultValue={p.valoare ?? ""} disabled={!indicator} className={inputCls} />
      </label>
      <label className="text-sm"><span className="text-xs text-stone-500">Suprafața (mp)</span>
        <input name="suprafata_mp" type="number" step="0.01" min={0} defaultValue={p.mp ?? ""} className={inputCls} />
      </label>
      <label className="text-sm"><span className="text-xs text-stone-500">Angajați</span>
        <input name="nr_angajati" type="number" min={0} defaultValue={p.angajati ?? ""} className={inputCls} />
      </label>
      <div>
        <Buton type="submit" variant="secundar" disabled={inLucru}>Salvează</Buton>
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <span className="ml-2 text-xs text-green-800">{stare.ok}</span>}
      </div>
    </form>
  );
}
