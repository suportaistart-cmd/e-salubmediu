import { notFound } from "next/navigation";
import { contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { Printeaza } from "@/components/printeaza";

// Formular de expediție/transport deșeuri periculoase, Anexa nr. 2 la HG 1061/2008 (rubricile 1–22).
export default async function Expeditie({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const { sb, firma: f } = await contextFirma(firma);
  const { data: p } = await sb
    .from("predari")
    .select("*, puncte_lucru(denumire, adresa), colectori(denumire, cui, adresa), colectori_propusi(denumire, cui), coduri_deseuri(denumire, periculos)")
    .eq("id", id).eq("firma_id", firma).single();
  if (!p || !p.coduri_deseuri?.periculos) notFound();
  const an = Number(p.data.slice(0, 4));
  const [{ data: sit }, { data: apr }] = await Promise.all([
    sb.from("periculoase_an").select("peste_1t").eq("firma_id", firma).eq("an", an).eq("cod_deseu", p.cod_deseu).maybeSingle(),
    sb.from("aprobari_transport").select("numar, data_emiterii").eq("firma_id", firma).contains("coduri_deseuri", [p.cod_deseu])
      .lte("data_emiterii", p.data).gte("valabil_pana_la", p.data).limit(1),
  ]);
  const colector = p.colectori ?? p.colectori_propusi;
  const t = Number(p.cantitate_kg) / 1000;
  const tone = t.toLocaleString("ro-RO", { maximumFractionDigits: 3 });
  const r = "border border-stone-400 px-3 py-2 align-top";
  const gol = "____________";
  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-sm">
      <div className="mb-4 flex justify-end"><Printeaza /></div>
      {sit?.peste_1t && !apr?.[0] && (
        <p className="nu-printa mb-4 rounded border border-red-300 bg-red-50 p-3 text-red-900">
          Peste 1 t/an din acest cod: transportul are nevoie de aprobarea APM (Anexa 1). Nu e înregistrată nicio aprobare valabilă la data predării.
        </p>
      )}
      <p className="text-right text-xs">Anexa nr. 2 la HG nr. 1061/2008</p>
      <h1 className="my-4 text-center text-lg font-semibold">FORMULAR DE EXPEDIȚIE/TRANSPORT DEȘEURI PERICULOASE</h1>
      <p className="mb-4 text-center">Nr. {p.expeditie_numar}/{fData(p.data)}</p>
      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={r}>1. Denumirea deșeurilor periculoase<br /><b>{p.coduri_deseuri?.denumire}</b></td><td className={r}>2. Cod deșeuri periculoase<br /><b>{p.cod_deseu}*</b></td></tr>
          <tr><td className={r}>3. Categoria cantitativă<br /><b>{sit?.peste_1t ? "peste 1 t/an" : "sub 1 t/an"}</b></td><td className={r}>4. Nr. formularului de aprobare a transportului<br /><b>{apr?.[0] ? `${apr[0].numar}/${fData(apr[0].data_emiterii)}` : sit?.peste_1t ? gol : "nu e cazul (sub 1 t/an)"}</b></td></tr>
          <tr><td className={r} colSpan={2}>5–7. Nr. de înregistrare: expeditor {gol} · transportator {gol} · destinatar {gol}</td></tr>
          <tr><td className={r}>8. Calitatea expeditorului<br /><b>generator</b></td><td className={r}>9. Transportator: delegat {gol}, nr. înmatriculare {gol}</td></tr>
          <tr><td className={r}>10. Calitatea destinatarului (operația)<br /><b>{p.destinatie === "reciclare" ? "valorificare" : "colectare / eliminare"}{p.operatie ? ` (${p.operatie})` : ""}</b></td><td className={r}>11. Cantitatea predată<br /><b>{tone} t</b></td></tr>
          <tr><td className={r}>12. Cantitatea primită: {gol} t<br />13. Cantitatea recepționată: {gol} t</td><td className={r}>14. Cantitatea respinsă: {gol} t</td></tr>
          <tr><td className={r}>15. Data predării de către expeditor<br /><b>{fData(p.data)}</b></td><td className={r}>16. Data predării către transportator: {gol}<br />17. Data primirii de către destinatar: {gol}</td></tr>
          <tr><td className={r} colSpan={2}>18. Expeditor: <b>{f.denumire}</b>, {f.sediu ?? "—"}, CUI {f.cui}; punct de lucru {p.puncte_lucru?.denumire}, {p.puncte_lucru?.adresa}<br />
            Transportator: {gol}<br />Destinatar: <b>{colector?.denumire}</b>{p.colectori?.adresa ? `, ${p.colectori.adresa}` : ""}, CUI {colector?.cui}</td></tr>
          <tr><td className={r}>20. Tipul mijloacelor de transport<br /><b>{p.mijloc_transport === "AS" ? "autospecială" : p.mijloc_transport}</b></td><td className={r}>21. Numărul și tipul ambalajelor<br />{gol}</td></tr>
          <tr><td className={r} colSpan={2}>22. Observații<br />Document de însoțire: {p.tip_document} nr. {p.numar_document}</td></tr>
        </tbody>
      </table>
      <p className="mt-6 text-xs">19. Semnătura și ștampila</p>
      <div className="mt-2 grid grid-cols-3 gap-6 text-center text-xs">
        <div>Expeditor<div className="mt-10 border-t border-stone-400" /></div>
        <div>Transportator<div className="mt-10 border-t border-stone-400" /></div>
        <div>Destinatar<div className="mt-10 border-t border-stone-400" /></div>
      </div>
    </div>
  );
}
