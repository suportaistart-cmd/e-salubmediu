"use client";
import { useActionState } from "react";
import { adaugaPersoana, invita } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

export function FormInvitatie({ firmaId }: { firmaId: string }) {
  const [s, a, l] = useActionState(invita.bind(null, firmaId), {});
  return (
    <form action={a} className="grid items-end gap-3 md:grid-cols-[2fr_1fr_auto]">
      <Camp eticheta="E-mail"><input name="email" type="email" required className={inputCls} /></Camp>
      <Camp eticheta="Rol">
        <select name="rol" className={inputCls}>
          <option value="operator">Operator (introduce predări)</option>
          <option value="consultant">Consultant de mediu</option>
          <option value="admin_firma">Administrator</option>
        </select>
      </Camp>
      <Buton disabled={l}>Creează invitația</Buton>
      <div className="md:col-span-3">
        {s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}
        {s.ok && <Mesaj tip="ok">{s.ok}<br /><code className="break-all">{s.link}</code></Mesaj>}
      </div>
    </form>
  );
}

export function FormPersoana({ firmaId }: { firmaId: string }) {
  const [s, a, l] = useActionState(adaugaPersoana.bind(null, firmaId), {});
  return (
    <form action={a} className="grid items-end gap-3 md:grid-cols-5">
      <Camp eticheta="Rol">
        <select name="rol" className={inputCls}>
          <option value="responsabil_deseuri">Responsabil cu gestiunea deșeurilor</option>
          <option value="reprezentant_legal">Reprezentant legal</option>
        </select>
      </Camp>
      <Camp eticheta="Nume"><input name="nume" required className={inputCls} /></Camp>
      <Camp eticheta="Funcție"><input name="functie" className={inputCls} /></Camp>
      <Camp eticheta="Decizia de numire"><input name="document" type="file" accept="image/*,application/pdf" className="block w-full text-xs" /></Camp>
      <Buton disabled={l}>Adaugă</Buton>
      <div className="md:col-span-5">{s.eroare && <Mesaj tip="eroare">{s.eroare}</Mesaj>}</div>
    </form>
  );
}
