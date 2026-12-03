"use client";
import { useActionState, useState } from "react";
import { autentificare, type Stare } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

export function FormLogin({ inapoi }: { inapoi: string }) {
  const [mod, setMod] = useState<"intrare" | "cont_nou">("intrare");
  const [stare, actiune, inLucru] = useActionState<Stare, FormData>(autentificare, {});
  return (
    <form action={actiune} className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
      <input type="hidden" name="mod" value={mod} />
      <input type="hidden" name="inapoi" value={inapoi} />
      {mod === "cont_nou" && (
        <Camp eticheta="Nume">
          <input name="nume" required className={inputCls} autoComplete="name" />
        </Camp>
      )}
      <Camp eticheta="E-mail">
        <input name="email" type="email" required className={inputCls} autoComplete="email" />
      </Camp>
      <Camp eticheta="Parolă" ajutor={mod === "cont_nou" ? "Cel puțin 8 caractere." : undefined}>
        <input name="parola" type="password" required minLength={8} className={inputCls}
          autoComplete={mod === "cont_nou" ? "new-password" : "current-password"} />
      </Camp>
      {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
      {stare.info && <Mesaj tip="ok">{stare.info}</Mesaj>}
      <Buton type="submit" disabled={inLucru} className="w-full">
        {mod === "intrare" ? "Intră în cont" : "Creează cont"}
      </Buton>
      <button type="button" className="w-full text-sm text-green-800 underline"
        onClick={() => setMod(mod === "intrare" ? "cont_nou" : "intrare")}>
        {mod === "intrare" ? "Nu ai cont? Creează unul" : "Am deja cont"}
      </button>
    </form>
  );
}
