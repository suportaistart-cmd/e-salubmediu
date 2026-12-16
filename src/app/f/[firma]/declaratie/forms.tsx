"use client";
import { useActionState, useState } from "react";
import { adaugaDecizie, adaugaPlata, ataseazaScan, marcheazaDepusa, platesteDeclaratia } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

function Rezultat({ s }: { s: { eroare?: string; ok?: string } }) {
  return <>{s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}{s.ok && <Mesaj tip="ok">{s.ok}</Mesaj>}</>;
}

export function FormDepusa({ firmaId, declaratieId }: { firmaId: string; declaratieId: string }) {
  const [s, a, l] = useActionState(marcheazaDepusa.bind(null, firmaId, declaratieId), {});
  return (
    <form action={a} className="grid items-end gap-3 md:grid-cols-4">
      <Camp eticheta="Nr. de înregistrare la organul fiscal"><input name="numar" required className={inputCls} /></Camp>
      <Camp eticheta="Data înregistrării"><input name="data" type="date" required className={inputCls} /></Camp>
      <Camp eticheta="Scanul declarației înregistrate" ajutor="Fotografia sau scanul cu numărul de înregistrare. Poți să-l adaugi și mai târziu.">
        <input name="dovada" type="file" accept="image/*,application/pdf" className="block w-full text-xs" />
      </Camp>
      <Buton disabled={l}>Marchează depusă</Buton>
      <div className="md:col-span-4"><Rezultat s={s} /></div>
    </form>
  );
}

export function FormDecizie({ firmaId, declaratii }: { firmaId: string; declaratii: { id: string; eticheta: string }[] }) {
  const [s, a, l] = useActionState(adaugaDecizie.bind(null, firmaId), {});
  const [difera, setDifera] = useState(false);
  return (
    <form action={a} className="grid gap-3 md:grid-cols-3">
      <Camp eticheta="Declarația">
        <select name="declaratie_id" className={inputCls}>{declaratii.map((d) => <option key={d.id} value={d.id}>{d.eticheta}</option>)}</select>
      </Camp>
      <Camp eticheta="Nr. decizie"><input name="numar" required className={inputCls} /></Camp>
      <Camp eticheta="Data deciziei"><input name="data" type="date" required className={inputCls} /></Camp>
      <Camp eticheta="Scadențe" ajutor="Câte una pe rând: data și suma, ex. „2027-03-31 500”.">
        <textarea name="scadente" rows={2} className={inputCls} />
      </Camp>
      <Camp eticheta="Decizia (PDF sau poză)"><input name="document" type="file" accept="image/*,application/pdf" className="block w-full text-xs" /></Camp>
      <label className="md:col-span-3 flex items-center gap-2 text-sm">
        <input type="checkbox" name="difera" checked={difera} onChange={(e) => setDifera(e.target.checked)} />
        Decizia diferă de declarație (altfel se salvează cu suma și cantitățile din declarație)
      </label>
      {difera && <div className="md:col-span-3 grid gap-3 md:grid-cols-3">
        <Camp eticheta="Suma din decizie (lei)"><input name="suma" required inputMode="decimal" className={inputCls} /></Camp>
        <Camp eticheta="Observații (opțional)" ajutor="UAT-ul poate impune diferit față de declarație, după regulile lui.">
          <input name="motiv" className={inputCls} />
        </Camp>
        <p className="md:col-span-3 text-xs text-stone-600">Cantitățile impuse de UAT pe fiecare fracție, din decizie (m³ pe an; 0 dacă fracția nu e impusă). După decizie, declarația inițială rămâne doar în arhivă: suma și cantitățile aprobate se folosesc peste tot.</p>
        <Camp eticheta="Reziduale (m³/an)"><input name="reziduale_mc" required inputMode="decimal" className={inputCls} /></Camp>
        <Camp eticheta="Reciclabile (m³/an)"><input name="reciclabile_mc" required inputMode="decimal" className={inputCls} /></Camp>
        <Camp eticheta="Biodeșeuri (m³/an)"><input name="biodegradabile_mc" required inputMode="decimal" className={inputCls} /></Camp>
      </div>}
      <div className="flex items-end"><Buton disabled={l}>{difera ? "Salvează decizia" : "Confirmă: decizia e la fel ca declarația"}</Buton></div>
      <div className="md:col-span-3"><Rezultat s={s} /></div>
    </form>
  );
}

export function FormPlata({ firmaId, decizieId }: { firmaId: string; decizieId: string }) {
  const [s, a, l] = useActionState(adaugaPlata.bind(null, firmaId, decizieId), {});
  return (
    <form action={a} className="mt-2 flex flex-wrap items-end gap-2 text-sm">
      <input name="data" type="date" required className={`${inputCls} w-40`} />
      <input name="suma" required inputMode="decimal" placeholder="lei" className={`${inputCls} w-28`} />
      <input name="document" type="file" accept="image/*,application/pdf" className="text-xs" />
      <Buton variant="secundar" disabled={l}>Adaugă plata</Buton>
      <Rezultat s={s} />
    </form>
  );
}

export function FormScan({ firmaId, declaratieId }: { firmaId: string; declaratieId: string }) {
  const [s, a, l] = useActionState(ataseazaScan.bind(null, firmaId, declaratieId), {});
  return (
    <form action={a} className="flex flex-wrap items-end gap-2 text-sm">
      <Camp eticheta="Scanul declarației înregistrate"><input name="scan" type="file" required accept="image/*,application/pdf" className="block text-xs" /></Camp>
      <Buton variant="secundar" disabled={l}>Încarcă scanul</Buton>
      <Rezultat s={s} />
    </form>
  );
}

export function FormPlataDeclaratie({ firmaId, declaratieId }: { firmaId: string; declaratieId: string }) {
  const [s, a, l] = useActionState(platesteDeclaratia.bind(null, firmaId, declaratieId), {});
  return (
    <form action={a} className="flex flex-wrap items-end gap-2 text-sm">
      <Camp eticheta="Data plății"><input name="data" type="date" required className={`${inputCls} w-40`} /></Camp>
      <Camp eticheta="Suma (lei)"><input name="suma" required inputMode="decimal" className={`${inputCls} w-28`} /></Camp>
      <Camp eticheta="Dovada plății"><input name="document" type="file" required accept="image/*,application/pdf" className="block text-xs" /></Camp>
      <Buton variant="secundar" disabled={l}>Adaugă plata</Buton>
      <Rezultat s={s} />
    </form>
  );
}
