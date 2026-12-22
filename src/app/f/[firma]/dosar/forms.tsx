"use client";
import { useActionState } from "react";
import { Buton, Mesaj, inputCls } from "@/components/ui";
import { adaugaAutorizatie, ataseazaCopie, type TabelCopie } from "./actions";

const fisier = <input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-xs" />;

export function FormCopie({ firmaId, tabel, id, text }: { firmaId: string; tabel: TabelCopie; id: string; text: string }) {
  const [s, a, l] = useActionState(ataseazaCopie.bind(null, firmaId, tabel, id), {});
  return (
    <details className="nu-printa mt-1">
      <summary className="cursor-pointer text-green-800 underline">{text}</summary>
      <form action={a} className="mt-1 space-y-1">
        {fisier}
        <Buton variant="secundar" disabled={l}>Încarcă</Buton>
        {s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}
      </form>
    </details>
  );
}

export function FormAutorizatie({ firmaId, contractId }: { firmaId: string; contractId: string }) {
  const [s, a, l] = useActionState(adaugaAutorizatie.bind(null, firmaId, contractId), {});
  return (
    <details className="nu-printa mt-1">
      <summary className="cursor-pointer text-green-800 underline">Adaugă autorizația colectorului</summary>
      <form action={a} className="mt-1 max-w-sm space-y-2">
        <input name="numar" required placeholder="Nr. autorizație de mediu" className={inputCls} />
        <label className="block text-xs">Valabilă până la<input name="valabil_pana_la" type="date" required className={inputCls} /></label>
        {fisier}
        <Buton variant="secundar" disabled={l}>Salvează</Buton>
        {s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}
      </form>
    </details>
  );
}
