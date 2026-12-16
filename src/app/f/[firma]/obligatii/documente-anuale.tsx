import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { Camp, Card, Tabel, inputCls } from "@/components/ui";
import { FormActiune } from "@/components/form-actiune";
import { adaugaDocumentAnual } from "./actions";

// Dovezile anuale ale unui modul: ce s-a depus, când, cu numărul de înregistrare și documentul.
export async function DocumenteAnuale({ firma, cale, tipuri, titlu }: { firma: string; cale: string; titlu: string; tipuri: { tip: string; eticheta: string }[] }) {
  const { sb } = await contextFirma(firma);
  const { data } = await sb.from("documente_anuale").select("*").eq("firma_id", firma).in("tip", tipuri.map((t) => t.tip)).order("an", { ascending: false });
  const nume = new Map(tipuri.map((t) => [t.tip, t.eticheta]));
  const an = anCurent();
  return (
    <Card titlu={titlu}>
      {(data ?? []).length > 0 && (
        <div className="mb-4">
          <Tabel cap={["Document", "Anul", "Depus la", "Nr. înregistrare"]}>
            {(data ?? []).map((d) => (
              <tr key={d.id}>
                <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${d.document_id}`}>{nume.get(d.tip)}</Link></td>
                <td className="px-2 py-2">{d.an}</td><td className="px-2 py-2">{fData(d.depus_la)}</td><td className="px-2 py-2">{d.numar_inregistrare ?? "—"}</td>
              </tr>
            ))}
          </Tabel>
        </div>
      )}
      <FormActiune actiune={adaugaDocumentAnual.bind(null, firma, cale)} buton="Înregistrează dovada">
        <Camp eticheta="Documentul"><select name="tip" className={inputCls}>{tipuri.map((t) => <option key={t.tip} value={t.tip}>{t.eticheta}</option>)}</select></Camp>
        <Camp eticheta="Anul la care se referă"><input name="an" type="number" required defaultValue={an - 1} className={inputCls} /></Camp>
        <Camp eticheta="Data depunerii"><input name="depus_la" type="date" required className={inputCls} /></Camp>
        <Camp eticheta="Nr. înregistrare" ajutor="Dacă există."><input name="numar_inregistrare" className={inputCls} /></Camp>
        <Camp eticheta="Dovada (PDF sau poză)" ajutor="Documentul depus, cu numărul de înregistrare sau confirmarea primirii."><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
      </FormActiune>
    </Card>
  );
}
