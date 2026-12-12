import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { termenViza } from "@/lib/sarcini-module";
import { Camp, Card, Mesaj, Tabel, Titlu, inputCls } from "@/components/ui";
import { FormActiune } from "@/components/form-actiune";
import { adaugaAutorizatie, adaugaCertificat } from "../actions";
import { DocumenteAnuale } from "../documente-anuale";

export default async function Autorizatie({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, gestioneaza } = await contextFirma(firma);
  const an = anCurent();
  const [{ data: aut }, { data: puncte }, { data: pers }] = await Promise.all([
    sb.from("autorizatii_mediu").select("*, puncte_lucru(denumire)").eq("firma_id", firma).order("data_emiterii", { ascending: false }),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma).eq("activ", true),
    sb.from("persoane_firma").select("id, nume, functie, certificat_document_id, certificat_valabil_pana").eq("firma_id", firma).eq("rol", "responsabil_deseuri"),
  ]);
  return (
    <>
      <Titlu titlu="Autorizația de mediu" subtitlu="Doar pentru activitățile care o cer. Viza anuală se cere cu 90–60 de zile înainte de ziua și luna emiterii (Ord. 1150/2020, art. 5 alin. (4))." />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/autorizatie`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Card titlu="Autorizații">
          {(aut ?? []).length === 0 ? <Mesaj>Nicio autorizație încă.</Mesaj> : (
            <Tabel cap={["Nr.", "Emitent", "Punct", "Emisă", `Viza ${an}: cererea între`]}>
              {(aut ?? []).map((a) => {
                const t = termenViza(a.data_emiterii, an);
                return (
                  <tr key={a.id}>
                    <td className="px-2 py-2"><Link className="text-green-800 underline" href={`/f/${firma}/document/${a.document_id}`}>{a.numar}</Link></td>
                    <td className="px-2 py-2">{a.emitent}</td><td className="px-2 py-2">{a.puncte_lucru?.denumire ?? "Toată firma"}</td>
                    <td className="px-2 py-2">{fData(a.data_emiterii)}</td><td className="px-2 py-2">{fData(t.de_la)} și {fData(t.pana_la)}</td>
                  </tr>
                );
              })}
            </Tabel>
          )}
          {gestioneaza && (
            <div className="mt-4">
              <FormActiune actiune={adaugaAutorizatie.bind(null, firma)} buton="Înregistrează autorizația">
                <Camp eticheta="Nr. autorizație"><input name="numar" required className={inputCls} /></Camp>
                <Camp eticheta="Data emiterii" ajutor="Dacă a fost revizuită, data emiterii inițiale."><input name="data_emiterii" type="date" required className={inputCls} /></Camp>
                <Camp eticheta="Emitent"><input name="emitent" required defaultValue="APM Constanța" className={inputCls} /></Camp>
                <Camp eticheta="Punct de lucru"><select name="punct_lucru_id" className={inputCls} defaultValue="">
                  <option value="">Toată firma</option>{(puncte ?? []).map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}</select></Camp>
                <Camp eticheta="Autorizația (PDF sau poză)"><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
              </FormActiune>
            </div>
          )}
        </Card>
        <DocumenteAnuale firma={firma} cale="autorizatie" titlu="Vizele anuale" tipuri={[{ tip: "viza_mediu", eticheta: "Viza anuală a autorizației de mediu" }]} />
        <Card titlu="Persoana responsabilă cu gestiunea deșeurilor (OUG 92/2021, art. 23 alin. (4)–(5))">
          {(pers ?? []).length === 0 ? (
            <Mesaj tip="atentie">Nicio persoană desemnată. Adaug-o la <Link className="underline" href={`/f/${firma}/membri`}>Utilizatori</Link>, cu decizia de numire.</Mesaj>
          ) : (
            <>
              <Tabel cap={["Persoana", "Certificat de instruire"]}>
                {(pers ?? []).map((p) => (
                  <tr key={p.id}>
                    <td className="px-2 py-2 font-medium">{p.nume}{p.functie && `, ${p.functie}`}</td>
                    <td className="px-2 py-2">{p.certificat_document_id
                      ? <Link className="text-green-800 underline" href={`/f/${firma}/document/${p.certificat_document_id}`}>încărcat{p.certificat_valabil_pana && `, valabil până la ${fData(p.certificat_valabil_pana)}`}</Link>
                      : <span className="text-red-700">lipsește</span>}</td>
                  </tr>
                ))}
              </Tabel>
              {gestioneaza && (
                <div className="mt-4">
                  <FormActiune actiune={adaugaCertificat.bind(null, firma)} buton="Înregistrează certificatul">
                    <Camp eticheta="Persoana"><select name="persoana_id" className={inputCls}>{(pers ?? []).map((p) => <option key={p.id} value={p.id}>{p.nume}</option>)}</select></Camp>
                    <Camp eticheta="Valabil până la" ajutor="Gol dacă nu are termen."><input name="certificat_valabil_pana" type="date" className={inputCls} /></Camp>
                    <Camp eticheta="Certificatul (PDF sau poză)" ajutor="Curs recunoscut conform OG 129/2000."><input name="document" type="file" required accept="image/*,application/pdf" className="block w-full text-sm" /></Camp>
                  </FormActiune>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </>
  );
}
