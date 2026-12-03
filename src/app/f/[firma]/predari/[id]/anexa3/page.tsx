import { notFound } from "next/navigation";
import { contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { Printeaza } from "@/components/printeaza";

export default async function Anexa3({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const { sb, firma: f } = await contextFirma(firma);
  const { data: p } = await sb
    .from("predari")
    .select("*, puncte_lucru(denumire, adresa), colectori(denumire, cui, adresa), colectori_propusi(denumire, cui), coduri_deseuri(denumire, periculos)")
    .eq("id", id)
    .single();
  if (!p) notFound();
  const colector = p.colectori ?? p.colectori_propusi;
  const r = "border border-stone-400 px-3 py-2 align-top";
  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-sm">
      <div className="mb-4 flex justify-end"><Printeaza /></div>
      {p.coduri_deseuri?.periculos && (
        <p className="nu-printa mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-amber-900">
          Deșeu periculos: transportul se face cu formularul pentru deșeuri periculoase din HG 1061/2008, nu cu Anexa 3.
        </p>
      )}
      <p className="text-right text-xs">Anexa nr. 3 la HG nr. 1061/2008</p>
      <h1 className="my-4 text-center text-lg font-semibold">FORMULAR DE ÎNCĂRCARE – DESCĂRCARE DEȘEURI NEPERICULOASE</h1>
      <p className="mb-4 text-center">Nr. {p.anexa3_numar}/{fData(p.data)}</p>
      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={r} colSpan={2}><b>Expeditor</b><br />{f.denumire}, CUI {f.cui}<br />Sediu: {f.sediu ?? "—"}<br />Punct de lucru: {p.puncte_lucru?.denumire}, {p.puncte_lucru?.adresa}</td></tr>
          <tr><td className={r} colSpan={2}><b>Transportator</b><br />{colector?.denumire}, CUI {colector?.cui}<br />Nr. mijloc de transport: ____________________</td></tr>
          <tr><td className={r} colSpan={2}><b>Destinatar</b><br />{colector?.denumire}, CUI {colector?.cui}{p.colectori?.adresa ? `, ${p.colectori.adresa}` : ""}</td></tr>
          <tr><td className={r}><b>Cod deșeu</b><br />{p.cod_deseu}</td><td className={r}><b>Denumire</b><br />{p.coduri_deseuri?.denumire}</td></tr>
          <tr><td className={r}><b>Cantitate</b><br />{(Number(p.cantitate_kg) / 1000).toLocaleString("ro-RO", { maximumFractionDigits: 3 })} t ({Number(p.cantitate_kg).toLocaleString("ro-RO")} kg)</td>
              <td className={r}><b>Destinația / operația</b><br />{p.destinatie === "reciclare" ? "Valorificare" : "Eliminare"}{p.operatie ? ` (${p.operatie})` : ""}</td></tr>
          <tr><td className={r}><b>Document de însoțire</b><br />{p.tip_document} nr. {p.numar_document}</td><td className={r}><b>Data încărcării</b><br />{fData(p.data)}</td></tr>
        </tbody>
      </table>
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs">
        <div>Expeditor<br />(nume, semnătură, ștampilă)<div className="mt-10 border-t border-stone-400" /></div>
        <div>Transportator<br />(nume, semnătură)<div className="mt-10 border-t border-stone-400" /></div>
        <div>Destinatar<br />(nume, semnătură, ștampilă)<div className="mt-10 border-t border-stone-400" /></div>
      </div>
    </div>
  );
}
