import { notFound } from "next/navigation";
import { contextFirma } from "@/lib/firma";
import { Printeaza } from "@/components/printeaza";

// Declarația de impunere a taxei speciale de salubrizare, utilizatori noncasnici, pe formularul Primăriei Murfatlar
// (Regulamentul serviciului de salubrizare, Anexa 2, Cap. V pct. 5.2, HCL 98/19.08.2026): pe fiecare lună, tipul recipientului (m³) pe rezidual, reciclabil și biodeșeu, și frecvența declarată.
// Se completează din tomberoanele bifate lunar în platformă.
const LUNI = ["Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie", "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"];
const FRACTII = ["reziduale", "reciclabile", "biodegradabile"] as const;

export default async function DeclaratieTomberoane({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ punct?: string; an?: string; tip?: string }> }) {
  const { firma } = await params;
  const q = await searchParams;
  const an = Number(q.an) || new Date().getFullYear();
  const { sb, firma: f } = await contextFirma(firma);
  const { data: p } = await sb.from("puncte_lucru").select("id, denumire, adresa, cod_caen, uat(denumire)").eq("firma_id", firma).eq("id", q.punct ?? "").maybeSingle();
  if (!p) notFound();
  const [{ data: randuri }, { data: indicatori }, { data: contracte }] = await Promise.all([
    sb.from("tomberoane_lunare").select("luna, volum_l, nr_containere, frecventa, nr_ridicari, mc, fractie")
      .eq("punct_lucru_id", p.id).gte("luna", `${an}-01-01`).lte("luna", `${an}-12-01`),
    sb.from("valori_indicatori").select("valoare, indicatori(cod)").eq("punct_lucru_id", p.id).eq("an", an),
    sb.from("contracte").select("numar, data, coduri_deseuri, colectori(denumire)").eq("firma_id", firma).eq("tip", "colector_separat"),
  ]);
  type R = { luna: string; volum_l: number; nr_containere: number; frecventa: string; nr_ridicari: number; mc: number; fractie: string | null };
  const rs = ((randuri ?? []) as unknown as R[]).filter((r) => r.fractie);
  const celula = (luna: number, fr: string) => rs.filter((r) => Number(r.luna.slice(5, 7)) === luna + 1 && r.fractie === fr);
  const m3 = (l: number) => (l / 1000).toLocaleString("ro-RO");
  const totalMc = (fr: string) => rs.filter((r) => r.fractie === fr).reduce((s, r) => s + Number(r.mc), 0);
  const frecvente = (fr: string) => [...new Set(rs.filter((r) => r.fractie === fr).map((r) => `${r.frecventa} (x${Number(r.nr_ridicari).toLocaleString("ro-RO")}/lună)`))].join("; ") || "—";
  const ind = (cod: string) => (indicatori as unknown as { valoare: number; indicatori: { cod: string } }[] | null)?.find((i) => i.indicatori.cod === cod)?.valoare;
  const ang = ind("angajat");
  const mp10 = ind("mp10");
  const uat = (p.uat as unknown as { denumire: string }).denumire;
  const rect = q.tip === "rectificativa";
  const c = "border border-stone-400 px-2 py-1";
  const linie = "inline-block min-w-40 border-b border-dotted border-stone-500";

  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-sm leading-relaxed">
      <div className="nu-printa mb-4 flex flex-wrap items-center justify-end gap-3">
        <a className="text-green-800 underline" href={`?punct=${p.id}&an=${an}&tip=${rect ? "initiala" : "rectificativa"}`}>{rect ? "Declarație inițială" : "Declarație rectificativă"}</a>
        <Printeaza />
      </div>
      {uat !== "Murfatlar" && (
        <p className="nu-printa mb-4 rounded border border-sky-200 bg-sky-50 p-3 text-sky-900">Formularul e cel al Primăriei Murfatlar (HCL 98/19.08.2026). Verifică dacă UAT-ul {uat} cere alt formular.</p>
      )}
      <h1 className="my-4 text-center text-base font-semibold">
        DECLARAȚIE DE IMPUNERE<br />pentru stabilirea taxei speciale de salubrizare pentru utilizatorii noncasnici<br />pentru anul {an}
      </h1>
      <p className="text-center">☐{!rect && "✓"} inițială &nbsp;&nbsp; ☐{rect && "✓"} rectificativă</p>
      <p className="text-center text-xs">În conformitate cu HCL 98/19.08.2026</p>

      <p className="mt-4">Subsemnatul <span className={linie} />, CNP <span className="inline-block min-w-28 border-b border-dotted border-stone-500" />, identificat cu B.I./C.I. seria <span className="inline-block min-w-12 border-b border-dotted border-stone-500" /> nr. <span className="inline-block min-w-20 border-b border-dotted border-stone-500" />, în calitate de reprezentant al</p>
      <p>Denumirea: <b>{f.denumire}</b>; sediul: {f.sediu ?? <span className={linie} />}; CUI: <b>{f.cui}</b>; nr. Registrul Comerțului: {f.nr_reg_com ?? <span className={linie} />}; e-mail: <span className={linie} />; telefon: <span className={linie} /></p>
      <p className="mt-2">Cod CAEN / tip de activitate: <b>{p.cod_caen ?? "—"}</b>; adresa punctului de lucru: <b>{p.adresa}</b> ({p.denumire})</p>
      <p>Număr angajați la punctul de lucru: <b>{ang ?? "—"}</b>; suprafață (m²): <b>{mp10 != null ? Number(mp10) * 10 : "—"}</b></p>

      <table className="mt-4 w-full border-collapse text-xs">
        <thead>
          <tr><th className={c} rowSpan={2}>Luna</th><th className={c} colSpan={3}>Tip recipient (mc) × frecvență (ridicări/lună)</th></tr>
          <tr><th className={c}>Rezidual*</th><th className={c}>Reciclabil (Hârtie/carton/plastic/metal/sticlă)</th><th className={c}>Biodeșeu</th></tr>
        </thead>
        <tbody>
          {LUNI.map((nume, i) => (
            <tr key={nume}>
              <td className={c}>{nume}</td>
              {FRACTII.map((fr) => (
                <td key={fr} className={`${c} tabular-nums`}>{celula(i, fr).map((r) => `${r.nr_containere > 1 ? `${r.nr_containere} × ` : ""}${m3(r.volum_l)} × ${Number(r.nr_ridicari).toLocaleString("ro-RO")}`).join(" + ") || "—"}</td>
              ))}
            </tr>
          ))}
          <tr className="font-medium"><td className={c}>Total (mc predați pe an)</td>
            {FRACTII.map((fr) => <td key={fr} className={`${c} tabular-nums`}>{totalMc(fr).toLocaleString("ro-RO", { maximumFractionDigits: 2 })}</td>)}</tr>
        </tbody>
      </table>
      <p className="mt-1 text-xs">*Densitatea deșeu rezidual (to/mc) – 0,35; densitatea deșeu reciclabil (to/mc) – 0,15.</p>
      <p className="text-xs">Datele se raportează pentru anul în curs sau anul anterior raportării, în funcție de specificul activității. Pentru sediul principal și pentru fiecare punct de lucru se completează declarații de impunere distincte.</p>

      <p className="mt-4 font-medium">Frecvența declarată</p>
      <ul className="list-disc pl-5">
        <li>Rezidual (frecvență lunară): {frecvente("reziduale")}</li>
        <li>Reciclabil (Hârtie/Carton, Plastic/Metal, Sticlă) (frecvență lunară): {frecvente("reciclabile")}</li>
        <li>Biodeșeu (frecvență lunară): {frecvente("biodegradabile")}</li>
      </ul>

      <p className="mt-4">Pentru fluxurile gestionate separat (deșeuri voluminoase, deșeuri din construcții și demolări, biodeșeuri verzi) anexez contractul încheiat cu o societate acreditată:</p>
      <ul className="list-disc pl-5">
        {(contracte ?? []).length === 0 ? <li>—</li> : (contracte as unknown as { numar: string; data: string; coduri_deseuri: string[]; colectori: { denumire: string } | null }[]).map((k) => (
          <li key={k.numar + k.data}>{k.colectori?.denumire ?? "colector"}, contract nr. {k.numar} din {k.data}, coduri {k.coduri_deseuri.join(", ")}</li>
        ))}
      </ul>
      <p className="mt-2">Declar că recipientele sunt inscripționate și de tip standard.</p>
      <p className="mt-4">Prin semnarea prezentei, declar că datele sunt corecte și complete, cunoscând că falsul în declarații se pedepsește potrivit legii.</p>
      <div className="mt-8 flex justify-between"><span>Data: <span className={linie} /></span><span>Semnătura: <span className={linie} /></span></div>
    </div>
  );
}
