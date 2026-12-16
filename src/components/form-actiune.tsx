"use client";
import { useActionState } from "react";
import { Buton, Mesaj } from "@/components/ui";

export type StareForm = { eroare?: string; ok?: string };

// Formular simplu pentru o acțiune de server: câmpurile vin ca children, mesajul apare sub ele.
export function FormActiune({ actiune, buton, children }: {
  actiune: (s: StareForm, f: FormData) => Promise<StareForm>; buton: string; children: React.ReactNode;
}) {
  const [stare, act, inLucru] = useActionState(actiune, {});
  return (
    <form action={act} className="grid gap-4 md:grid-cols-2">
      {children}
      <div className="space-y-3 md:col-span-2">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>{buton}</Buton>
      </div>
    </form>
  );
}
