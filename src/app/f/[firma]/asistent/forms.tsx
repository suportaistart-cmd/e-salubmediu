"use client";
import { useActionState, useState } from "react";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";
import { intreaba, salveazaCheia, testeazaForm, type StareAsistent } from "./actions";

const IMPLICIT = { anthropic: "claude-opus-5-5", openai: "gpt-6.2-sol", google: "gemini-3.8-flash" } as const;
type F = keyof typeof IMPLICIT;

export function FormCheie({ firmaId, furnizor: initial }: { firmaId: string; furnizor?: F }) {
  const [stare, act, inLucru] = useActionState(salveazaCheia.bind(null, firmaId), {});
  const [f, setF] = useState<F>(initial ?? "anthropic");
  return (
    <form action={act} className="grid gap-4 md:grid-cols-2">
      <Camp eticheta="Serviciul AI">
        <select name="furnizor" value={f} onChange={(e) => setF(e.target.value as F)} className={inputCls}>
          <option value="anthropic">Anthropic (Claude)</option>
          <option value="google">Google (Gemini)</option>
          <option value="openai">OpenAI (ChatGPT)</option>
        </select>
      </Camp>
      <Camp eticheta="Cheia API" ajutor="Se salvează criptat și nu se mai afișează. Vei vedea doar ultimele 4 caractere.">
        <input name="cheie" type="password" autoComplete="off" spellCheck={false} required className={inputCls} />
      </Camp>
      <Camp eticheta="Model (opțional)" ajutor={`Lasă gol pentru modelul recomandat: ${IMPLICIT[f]}.`}>
        <input name="model" placeholder={IMPLICIT[f]} className={inputCls} />
      </Camp>
      {f === "openai" && (
        <label className="flex items-start gap-2 text-sm md:mt-6">
          <input type="checkbox" name="regiune_ue" className="mt-1" />
          <span>Cheia e dintr-un proiect OpenAI cu datele în Europa („Data residency: Europe”)</span>
        </label>
      )}
      <div className="space-y-3 md:col-span-2">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>{inLucru ? "Salvez și testez…" : "Salvează și testează"}</Buton>
      </div>
    </form>
  );
}

export function ButonTest({ firmaId }: { firmaId: string }) {
  const [stare, act, inLucru] = useActionState(testeazaForm.bind(null, firmaId), {});
  return (
    <form action={act} className="space-y-2">
      <Buton variant="secundar" type="submit" disabled={inLucru}>{inLucru ? "Testez…" : "Testează conexiunea"}</Buton>
      {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
      {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
    </form>
  );
}

export function Asistent({ firmaId }: { firmaId: string }) {
  const [stare, act, inLucru] = useActionState<StareAsistent, FormData>(intreaba.bind(null, firmaId), {});
  return (
    <div className="space-y-3">
      <form action={act} className="flex flex-col gap-2 md:flex-row">
        <input name="intrebare" required maxLength={2000} placeholder="Ex.: Până când depun raportul anual la APM?" defaultValue={stare.intrebare} className={inputCls} />
        <Buton type="submit" disabled={inLucru}>{inLucru ? "Mă gândesc…" : "Întreabă"}</Buton>
      </form>
      {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
      {stare.raspuns && <div className="whitespace-pre-wrap rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm">{stare.raspuns}</div>}
      <p className="text-xs text-stone-500">Răspunsurile vin din ghidul platformei și pot greși. Verifică la sursa oficială înainte de a depune ceva.</p>
    </div>
  );
}
