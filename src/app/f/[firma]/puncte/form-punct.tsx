"use client";
import { useActionState, useState } from "react";
import { adaugaPunct } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

type Profil = { id: string; denumire: string; coduri_caen: string[] };

export function FormPunct({ firmaId, uaturi, profiluri }: { firmaId: string; uaturi: { id: string; denumire: string; tip: string }[]; profiluri: Profil[] }) {
  const [stare, actiune, inLucru] = useActionState(adaugaPunct.bind(null, firmaId), {});
  const [caen, setCaen] = useState("");
  const [profil, setProfil] = useState("");
  const propus = profiluri.find((p) => caen.length >= 4 && p.coduri_caen.includes(caen.slice(0, 4)));

  return (
    <form action={actiune} className="grid gap-4 md:grid-cols-2">
      <Camp eticheta="Denumire" ajutor="Ex. „Magazin Mamaia” sau „Sediu”.">
        <input name="denumire" required className={inputCls} />
      </Camp>
      <Camp eticheta="UAT (localitatea)">
        <select name="uat_id" required className={inputCls} defaultValue="">
          <option value="" disabled>Alege localitatea</option>
          {uaturi.map((u) => <option key={u.id} value={u.id}>{u.denumire} ({u.tip})</option>)}
        </select>
      </Camp>
      <Camp eticheta="Adresa">
        <input name="adresa" required className={inputCls} />
      </Camp>
      <Camp eticheta="Cod CAEN al activității de aici" ajutor="Din certificatul constatator al punctului de lucru.">
        <input name="cod_caen" value={caen} onChange={(e) => { setCaen(e.target.value); const p = profiluri.find((x) => x.coduri_caen.includes(e.target.value.slice(0, 4))); if (p) setProfil(p.id); }} className={inputCls} placeholder="ex. 4711" />
      </Camp>
      <Camp eticheta="Profil de activitate" ajutor={propus ? `Propus după CAEN: ${propus.denumire}. Confirmă sau alege altul.` : "Profilul alege normele de calcul și codurile de deșeuri tipice."}>
        <select name="profil_id" value={profil} onChange={(e) => setProfil(e.target.value)} required className={inputCls}>
          <option value="" disabled>Alege profilul</option>
          {profiluri.map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Zile de funcționare pe an" ajutor="Pentru activitate sezonieră, zilele reale (ex. 120), dovedite cu autorizația sezonieră.">
        <input name="zile" type="number" min={1} max={366} defaultValue={365} className={inputCls} />
      </Camp>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sezonier" /> Activitate sezonieră</label>
      <div className="md:col-span-2 space-y-3">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>Adaugă punctul de lucru</Buton>
      </div>
    </form>
  );
}
