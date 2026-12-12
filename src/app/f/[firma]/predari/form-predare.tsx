"use client";
import { useActionState, useRef, useState, useEffect } from "react";
import { adaugaPredare } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

type Cod = { cod: string; denumire: string; periculos: boolean };
type Recurenta = { punct_lucru_id: string; contract_id: string; cod_deseu: string; tip_document: string; mijloc_transport: string };

export function FormPredare(p: {
  firmaId: string;
  puncte: { id: string; denumire: string; tipice: string[] }[];
  contracte: { id: string; eticheta: string; coduri: string[] }[];
  coduri: Cod[];
  densitati: Record<string, number>;
  recurente: Recurenta[];
}) {
  const [punct, setPunct] = useState(p.puncte[0]?.id ?? "");
  const [contract, setContract] = useState(p.contracte[0]?.id ?? "");
  const [cod, setCod] = useState("");
  const [mod, setMod] = useState<"kg" | "volum">("kg");
  const [volum, setVolum] = useState(120);
  const [nr, setNr] = useState(1);
  const [cantitate, setCantitate] = useState("");
  const [data, setData] = useState("");
  const [tipDoc, setTipDoc] = useState("aviz");
  const [nrDoc, setNrDoc] = useState("");
  const [mijloc, setMijloc] = useState("AS");
  const [stare, actiune, inLucru] = useActionState(async (prev: Awaited<ReturnType<typeof adaugaPredare>>, fd: FormData) => {
    const r = await adaugaPredare(p.firmaId, prev, fd);
    if (r.ok) { setCantitate(""); setData(""); setNrDoc(""); }
    return r;
  }, {});
  const form = useRef<HTMLFormElement>(null);
  const poza = useRef<HTMLInputElement>(null);
  useEffect(() => { if (stare.ok) form.current?.reset(); }, [stare]);

  function folosesteRecurenta(r: Recurenta) {
    setPunct(r.punct_lucru_id); setContract(r.contract_id); setCod(r.cod_deseu);
    setTipDoc(r.tip_document); setMijloc(r.mijloc_transport); setMod("kg");
    setCantitate(""); setData(""); setNrDoc("");
    if (poza.current) poza.current.value = "";
    form.current?.querySelector<HTMLInputElement>("input[name=cantitate_kg]")?.focus();
  }
  const eticheta = (id: string) => p.contracte.find((c) => c.id === id)?.eticheta.split(" (")[0] ?? "";
  const punctNume = (id: string) => p.puncte.find((x) => x.id === id)?.denumire ?? "";

  const tipice = p.puncte.find((x) => x.id === punct)?.tipice ?? [];
  const dinContract = p.contracte.find((c) => c.id === contract)?.coduri ?? [];
  const primele = dinContract.length ? dinContract : tipice;
  const ordonate = [...p.coduri.filter((c) => primele.includes(c.cod)), ...p.coduri.filter((c) => !primele.includes(c.cod))];
  const dens = p.densitati[cod];
  const kgEstimat = dens ? Math.round(((volum * nr) / 1000) * dens * 10) / 10 : null;

  if (p.puncte.length === 0 || p.contracte.length === 0)
    return <Mesaj tip="atentie">Adaugă întâi un punct de lucru și un contract cu operatorul sau colectorul.</Mesaj>;

  return (
    <form ref={form} action={actiune} className="grid gap-4 md:grid-cols-3">
      <input type="hidden" name="mod" value={mod} />
      {p.recurente.length > 0 && (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm md:col-span-3">
          <p className="mb-2 font-medium">Predări obișnuite, încă neînregistrate luna aceasta</p>
          <ul className="space-y-1">
            {p.recurente.map((r) => (
              <li key={`${r.punct_lucru_id}|${r.contract_id}|${r.cod_deseu}`} className="flex flex-wrap items-center gap-2">
                <span><span className="font-mono">{r.cod_deseu}</span> către {eticheta(r.contract_id)}{p.puncte.length > 1 ? ` · ${punctNume(r.punct_lucru_id)}` : ""}</span>
                <button type="button" onClick={() => folosesteRecurenta(r)} className="text-green-800 underline">Completează</button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-stone-500">Se completează colectorul și codul. Tu pui cantitatea, data, numărul documentului și poza lui.</p>
        </div>
      )}
      <Camp eticheta="Punct de lucru">
        <select name="punct_lucru_id" value={punct} onChange={(e) => setPunct(e.target.value)} className={inputCls}>
          {p.puncte.map((x) => <option key={x.id} value={x.id}>{x.denumire}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Predat către">
        <select name="contract_id" value={contract} onChange={(e) => setContract(e.target.value)} className={inputCls}>
          {p.contracte.map((c) => <option key={c.id} value={c.id}>{c.eticheta}</option>)}
        </select>
      </Camp>
      <Camp eticheta="Cod deșeu" ajutor="Primele în listă sunt codurile tipice activității sau cele din contract.">
        <select name="cod_deseu" value={cod} onChange={(e) => setCod(e.target.value)} required className={inputCls}>
          <option value="" disabled>Alege codul</option>
          {ordonate.map((c) => <option key={c.cod} value={c.cod}>{c.cod}{c.periculos ? "*" : ""} — {c.denumire}</option>)}
        </select>
      </Camp>
      <div className="md:col-span-3">
        <div className="mb-2 flex gap-4 text-sm">
          <label className="flex items-center gap-1"><input type="radio" checked={mod === "kg"} onChange={() => setMod("kg")} /> Am greutatea (kg)</label>
          <label className="flex items-center gap-1"><input type="radio" checked={mod === "volum"} onChange={() => setMod("volum")} /> Știu doar pubelele / containerele</label>
        </div>
        {mod === "kg" ? (
          <input name="cantitate_kg" type="number" step="0.001" min="0.001" required placeholder="kg" value={cantitate} onChange={(e) => setCantitate(e.target.value)} className={`${inputCls} max-w-xs`} />
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input name="nr_recipiente" type="number" min={1} value={nr} onChange={(e) => setNr(Number(e.target.value))} className={`${inputCls} w-20`} />
            <span>×</span>
            <select name="volum_litri" value={volum} onChange={(e) => setVolum(Number(e.target.value))} className={`${inputCls} w-48`}>
              <option value={120}>pubelă 120 l</option><option value={240}>pubelă 240 l</option>
              <option value={660}>container 660 l</option><option value={1100}>container 1,1 m³</option>
            </select>
            <span className="text-stone-600">{kgEstimat != null ? `≈ ${kgEstimat.toLocaleString("ro-RO")} kg (densitate ${dens} kg/m³)` : cod ? "fără densitate pentru acest cod" : "alege codul"}</span>
          </div>
        )}
      </div>
      <Camp eticheta="Data predării"><input name="data" type="date" required max={new Date().toISOString().slice(0, 10)} value={data} onChange={(e) => setData(e.target.value)} className={inputCls} /></Camp>
      <Camp eticheta="Document de predare">
        <select name="tip_document" value={tipDoc} onChange={(e) => setTipDoc(e.target.value)} className={inputCls}>
          <option>aviz</option><option>bon de cântar</option><option>factură</option><option>proces-verbal</option><option>formular HG 1061</option>
        </select>
      </Camp>
      <Camp eticheta="Număr document"><input name="numar_document" required value={nrDoc} onChange={(e) => setNrDoc(e.target.value)} className={inputCls} /></Camp>
      <Camp eticheta="Mijlocul de transport" ajutor="HG 856/2002, Anexa 1. De regulă colectorul vine cu autospeciala.">
        <select name="mijloc_transport" value={mijloc} onChange={(e) => setMijloc(e.target.value)} className={inputCls}>
          <option value="AS">AS – autospecială</option><option value="AN">AN – auto nespecial</option>
          <option value="H">H – transport hidraulic</option><option value="CF">CF – cale ferată</option><option value="A">A – altele</option>
        </select>
      </Camp>
      <Camp eticheta="Poza documentului" ajutor="Fotografiază avizul sau bonul cu telefonul.">
        <input ref={poza} name="document" type="file" accept="image/*,application/pdf" capture="environment" className="block w-full text-sm" />
      </Camp>
      <div className="space-y-3 md:col-span-3">
        {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
        {stare.ok && <Mesaj tip="ok">{stare.ok}</Mesaj>}
        {stare.avertisment && <Mesaj tip="atentie">{stare.avertisment}</Mesaj>}
        <Buton type="submit" disabled={inLucru}>Salvează predarea</Buton>
      </div>
    </form>
  );
}
