import { contextFirma } from "@/lib/firma";
import { Printeaza } from "@/components/printeaza";
import { anexa1An, frecventa, tone, TIP_STOCARE, type RandAnexa1 } from "../date";

const LUNI = ["Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie", "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"];

// Evidența gestiunii deșeurilor după modelul HG 856/2002 Anexa 1, câte o pagină pe cod; se printează sau se salvează PDF.
export default async function Anexa1({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string; punct?: string }> }) {
  const { firma } = await params;
  const sp = await searchParams;
  const an = Number(sp.an);
  const { sb, firma: f } = await contextFirma(firma);
  const [{ data: p }, { data: coduri }, randuri] = await Promise.all([
    sb.from("puncte_lucru").select("denumire, adresa").eq("id", sp.punct ?? "").single(),
    sb.from("coduri_deseuri").select("cod, denumire"),
    anexa1An(sb, firma, an, sp.punct),
  ]);
  const den = new Map((coduri ?? []).map((c) => [c.cod, c.denumire]));
  const perCod = new Map<string, Map<number, RandAnexa1>>();
  for (const r of randuri) {
    if (!perCod.has(r.cod_deseu)) perCod.set(r.cod_deseu, new Map());
    perCod.get(r.cod_deseu)!.set(new Date(r.luna).getMonth(), r);
  }
  const td = "border border-stone-400 px-1.5 py-1";
  const n = "border border-stone-400 px-1.5 py-1 text-right tabular-nums";
  const suma = (l: Map<number, RandAnexa1>, k: "generat_kg" | "valorificat_kg" | "eliminat_kg") => [...l.values()].reduce((s, r) => s + Number(r[k]), 0);
  return (
    <div className="mx-auto max-w-5xl bg-white p-6 text-xs">
      <div className="nu-printa mb-4 flex items-center justify-between gap-4">
        <p className="text-stone-600">Câte o pagină pe cod de deșeu. Cantitățile vin din predări; generatorul nu tratează deșeul.</p>
        <Printeaza />
      </div>
      {perCod.size === 0 && <p>Nicio predare în {an}.</p>}
      {[...perCod.entries()].map(([cod, luni]) => {
        const prima = [...luni.values()][0];
        return (
          <section key={cod} className="mb-10 break-after-page">
            <p className="text-right">Anexa nr. 1 la HG nr. 856/2002</p>
            <h1 className="my-3 text-center text-base font-semibold">EVIDENȚA GESTIUNII DEȘEURILOR</h1>
            <p>Agentul economic: <b>{f.denumire}</b>, CUI {f.cui} · Punct de lucru: {p?.denumire}, {p?.adresa}</p>
            <p>Anul: <b>{an}</b> · Tipul de deșeu: {den.get(cod)} · cod <b className="font-mono">{cod}</b> · Starea fizică: {prima.stare_fizica ?? "solidă"} · Unitatea de măsură: tone</p>

            <h2 className="mt-4 mb-1 font-semibold">1. Generarea deșeurilor</h2>
            <table className="w-full border-collapse">
              <thead><tr>{["Nr.", "Luna", "Generate", "din care: valorificată", "eliminată final", "rămasă în stoc"].map((h) => <th key={h} className={td}>{h}</th>)}</tr></thead>
              <tbody>
                {LUNI.map((l, i) => { const r = luni.get(i); return (
                  <tr key={l}><td className={td}>{i + 1}</td><td className={td}>{l}</td>
                    <td className={n}>{r ? tone(r.generat_kg) : ""}</td><td className={n}>{r ? tone(r.valorificat_kg) : ""}</td>
                    <td className={n}>{r ? tone(r.eliminat_kg) : ""}</td><td className={n}>{r ? tone(r.stoc_kg) : ""}</td></tr>); })}
                <tr className="font-semibold"><td className={td} colSpan={2}>TOTAL AN</td><td className={n}>{tone(suma(luni, "generat_kg"))}</td>
                  <td className={n}>{tone(suma(luni, "valorificat_kg"))}</td><td className={n}>{tone(suma(luni, "eliminat_kg"))}</td><td className={n}></td></tr>
              </tbody>
            </table>

            <h2 className="mt-4 mb-1 font-semibold">2. Stocarea provizorie, tratarea și transportul deșeurilor</h2>
            <table className="w-full border-collapse">
              <thead>
                <tr><th className={td} rowSpan={2}>Nr.</th><th className={td} rowSpan={2}>Luna</th><th className={td} rowSpan={2}>Secția</th>
                  <th className={td} colSpan={2}>Stocare</th><th className={td} colSpan={3}>Tratare</th><th className={td} colSpan={3}>Transport</th></tr>
                <tr>{["Cantitatea", "Tipul", "Cantitatea", "Modul", "Scopul", "Mijlocul", "Destinația", "Frecvența colectării"].map((h) => <th key={h} className={td}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {LUNI.map((l, i) => { const r = luni.get(i); return (
                  <tr key={l}><td className={td}>{i + 1}</td><td className={td}>{l}</td><td className={td}>{r ? p?.denumire : ""}</td>
                    <td className={n}>{r ? tone(r.generat_kg) : ""}</td><td className={td}>{r ? (r.tip_stocare ?? "CT") : ""}</td>
                    <td className={n}>{r ? "—" : ""}</td><td className={td}>{r ? "—" : ""}</td><td className={td}>{r ? "—" : ""}</td>
                    <td className={td}>{r?.mijloace_transport}</td><td className={td}>{r?.destinatii}</td><td className={td}>{r ? frecventa(r) : ""}</td></tr>); })}
              </tbody>
            </table>

            {(["valorificare", "eliminare"] as const).map((tip, k) => (
              <div key={tip}>
                <h2 className="mt-4 mb-1 font-semibold">{k + 3}. {tip === "valorificare" ? "Valorificarea" : "Eliminarea"} deșeurilor</h2>
                <table className="w-full border-collapse">
                  <thead><tr>{["Nr.", "Luna", `Cantitatea de deșeu ${tip === "valorificare" ? "valorificată" : "eliminată"}`, `Operația de ${tip}`, `Agentul economic care efectuează operația de ${tip}`].map((h) => <th key={h} className={td}>{h}</th>)}</tr></thead>
                  <tbody>
                    {LUNI.map((l, i) => { const r = luni.get(i); const kgv = r ? Number(tip === "valorificare" ? r.valorificat_kg : r.eliminat_kg) : 0; return (
                      <tr key={l}><td className={td}>{i + 1}</td><td className={td}>{l}</td><td className={n}>{kgv ? tone(kgv) : ""}</td>
                        <td className={td}>{kgv ? (tip === "valorificare" ? r?.operatii_valorificare : r?.operatii_eliminare) ?? "—" : ""}</td>
                        <td className={td}>{kgv ? (tip === "valorificare" ? r?.operatori_valorificare : r?.operatori_eliminare) : ""}</td></tr>); })}
                    <tr className="font-semibold"><td className={td} colSpan={2}>TOTAL AN</td>
                      <td className={n}>{tone(suma(luni, tip === "valorificare" ? "valorificat_kg" : "eliminat_kg"))}</td><td className={td} colSpan={2}></td></tr>
                  </tbody>
                </table>
              </div>
            ))}
            <p className="mt-3 text-[10px] text-stone-600">
              Tip stocare: {Object.entries(TIP_STOCARE).map(([k, v]) => `${k} ${v}`).join(", ")}. Transport: AS autospeciale, AN auto nespecial, H hidraulic, CF cale ferată, A altele.
              Destinația: DO depozitul de deșeuri, I incinerare, Vr valorificare prin agenți economici autorizați, Ve valorificare energetică, A altele.
              Tratare „—”: generatorul nu tratează deșeul, îl predă colectorului.
            </p>
          </section>
        );
      })}
    </div>
  );
}
