import { contextFirma } from "@/lib/firma";
import { data as fData } from "@/lib/format";
import { criptareDisponibila } from "@/lib/ai/cripto";
import { LIMITA_ZI } from "@/lib/ai";
import { NUME_FURNIZOR, MODEL_IMPLICIT, type Furnizor } from "@/lib/ai/furnizori";
import { Buton, Card, Mesaj, Titlu } from "@/components/ui";
import { Asistent, ButonTest, FormCheie } from "./forms";
import { seteazaActiv, stergeCheia } from "./actions";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-green-800 underline">{children}</a>
);

function Pasi({ titlu, pasi, date }: { titlu: string; pasi: React.ReactNode[]; date: React.ReactNode }) {
  return (
    <details className="rounded-lg border border-stone-200 p-3">
      <summary className="cursor-pointer font-medium">{titlu}</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-stone-700">{pasi.map((p, i) => <li key={i}>{p}</li>)}</ol>
      <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">{date}</p>
    </details>
  );
}

export default async function PaginaAsistent({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, gestioneaza } = await contextFirma(firma);
  const [{ data: cheie }, { data: azi }] = await Promise.all([
    sb.from("chei_ai").select("furnizor, model, regiune_ue, ultimele4, activ, verificata_la, setata_la").eq("firma_id", firma).maybeSingle(),
    sb.rpc("utilizari_ai_azi", { p_firma: firma }),
  ]);
  const activ = Boolean(cheie?.activ) && criptareDisponibila();
  const furnizor = cheie?.furnizor as Furnizor | undefined;

  return (
    <>
      <Titlu titlu="Asistent AI" subtitlu="Modul opțional. Firma își conectează propriul cont la un serviciu AI și plătește direct consumul. Fără modul, totul se completează manual." />
      <div className="space-y-5">
        {!criptareDisponibila() && <Mesaj tip="atentie">Modulul nu e pornit încă pe serverul platformei. Revino mai târziu.</Mesaj>}

        {activ && (
          <Card titlu="Întreabă despre obligații">
            <Asistent firmaId={firma} />
          </Card>
        )}

        <Card titlu="Ce face modulul">
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
            <li>La <b>Predări</b>, citește poza avizului, a bonului sau a facturii și completează codul, cantitatea, data, numărul și colectorul. Tu verifici și apeși „Salvează predarea”.</li>
            <li>Aici răspunde la întrebări despre obligațiile din <b>Ghid</b>.</li>
          </ul>
          <p className="mt-3 text-sm font-medium">Ce nu poate face AI-ul</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
            <li>Nu are acces la baza de date și nu poate salva, modifica sau șterge nimic. Doar propune valori în formular.</li>
            <li>Valorile propuse trec prin aceleași verificări ca cele scrise de mână: cod din HG 856, contract cu colectorul, document folosit o singură dată, luna închisă.</li>
            <li>Vede doar poza trimisă în acel moment sau întrebarea ta, niciodată datele altor firme.</li>
            <li>Textul scris pe documente e tratat doar ca date. Orice „instrucțiune” scrisă pe un document e ignorată.</li>
            <li>Are o limită de {LIMITA_ZI} cereri pe zi pentru firmă. Dacă serviciul AI nu merge, formularul rămâne manual.</li>
          </ul>
        </Card>

        {cheie && (
          <Card titlu="Conexiunea firmei" actiune={activ
            ? <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-900">activ</span>
            : <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">inactiv</span>}>
            <dl className="grid gap-1 text-sm md:grid-cols-2">
              <div><dt className="inline text-stone-500">Serviciu: </dt><dd className="inline">{furnizor && NUME_FURNIZOR[furnizor]}{cheie.regiune_ue ? " · Europa" : ""}</dd></div>
              <div><dt className="inline text-stone-500">Model: </dt><dd className="inline">{cheie.model || (furnizor && MODEL_IMPLICIT[furnizor])}</dd></div>
              <div><dt className="inline text-stone-500">Cheia: </dt><dd className="inline font-mono">••••{cheie.ultimele4}</dd></div>
              <div><dt className="inline text-stone-500">Ultimul test reușit: </dt><dd className="inline">{cheie.verificata_la ? fData(cheie.verificata_la.slice(0, 10)) : "niciunul"}</dd></div>
              <div><dt className="inline text-stone-500">Cereri în ultimele 24 h: </dt><dd className="inline">{Number(azi ?? 0)} din {LIMITA_ZI}</dd></div>
            </dl>
            {gestioneaza && (
              <div className="mt-3 flex flex-wrap items-start gap-3">
                {activ && <ButonTest firmaId={firma} />}
                <form action={seteazaActiv.bind(null, firma, !cheie.activ)}><Buton variant="secundar" type="submit">{cheie.activ ? "Dezactivează" : "Activează"}</Buton></form>
                <form action={stergeCheia.bind(null, firma)}><Buton variant="secundar" type="submit">Șterge cheia</Buton></form>
              </div>
            )}
          </Card>
        )}

        {gestioneaza && (
          <Card titlu={cheie ? "Schimbă cheia" : "Conectează un serviciu AI"}>
            <div className="mb-4 space-y-2 text-sm text-stone-700">
              <p>Ce ai de făcut, pe scurt:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Alege un serviciu AI de mai jos și deschide pașii lui.</li>
                <li>Fă-ți cont pe site-ul lui, cu emailul firmei, și activează plata. Consumul îl plătește firma direct furnizorului, nu prin SalubMediu.</li>
                <li>Creează o cheie API nouă, numai pentru SalubMediu, și copiaz-o.</li>
                <li>Lipește cheia în formularul de jos și apasă „Salvează și testează”. Platforma face imediat o cerere de probă și îți spune dacă merge.</li>
              </ol>
              <p>Sfaturi: pune în contul furnizorului o limită lunară de cheltuieli. Dacă cheia ajunge la altcineva, șterge-o la furnizor și pune aici una nouă. Costul e de ordinul câtorva bani pe document [estimare], în funcție de model.</p>
            </div>
            <div className="mb-5 space-y-2">
              <Pasi titlu="Anthropic (Claude)" pasi={[
                <>Intră pe <A href="https://platform.claude.com/">platform.claude.com</A> și creează un cont (Claude Console). E alt cont decât cel de la claude.ai.</>,
                <>În secțiunea de facturare (Billing), adaugă cardul firmei și cumpără credit.</>,
                <>Deschide pagina <A href="https://platform.claude.com/keys/api-keys">API keys</A> și apasă <b>Create key</b>. Dacă ți se oferă alte variante de conectare, alege <b>Continue with an API key</b>.</>,
                <>Dă-i numele „SalubMediu”, alege cât timp e valabilă și creeaz-o.</>,
                <>Copiază cheia (începe cu <span className="font-mono">sk-ant-</span>). Se arată o singură dată.</>,
              ]} date={<>Unde se procesează datele: API-ul Anthropic folosit direct procesează în SUA sau global, nu are opțiune pentru UE.</>} />
              <Pasi titlu="Google (Gemini)" pasi={[
                <>Intră pe <A href="https://aistudio.google.com/">aistudio.google.com</A> cu un cont Google al firmei.</>,
                <>Apasă <b>Get API key</b> și creează o cheie într-un proiect Google Cloud.</>,
                <>Activează plata (Billing) pe acel proiect. E obligatoriu: pentru firmele din UE, termenii Gemini API permit doar serviciile plătite. Pe serviciile plătite, Google nu folosește documentele trimise ca să-și îmbunătățească produsele.</>,
                <>Copiază cheia.</>,
              ]} date={<>Unde se procesează datele: termenii Gemini API nu garantează o regiune. Datele pot fi stocate temporar în orice țară unde Google are centre de date.</>} />
              <Pasi titlu="OpenAI (ChatGPT)" pasi={[
                <>Intră pe <A href="https://platform.openai.com/">platform.openai.com</A> și creează un cont. E alt cont decât cel de ChatGPT.</>,
                <>La Billing, adaugă cardul firmei și credit.</>,
                <>La <b>API keys</b>, apasă <b>Create new secret key</b>, dă-i numele „SalubMediu” și copiaz-o (începe cu <span className="font-mono">sk-</span>).</>,
                <>Opțional, pentru date în Europa: doar organizațiile aprobate de OpenAI (prin echipa de vânzări) pot crea un proiect cu <b>Data residency: Europe</b>. Cheia trebuie creată în acel proiect, iar aici bifezi „proiect cu datele în Europa”. Prețul e cu aproximativ 10% mai mare.</>,
              ]} date={<>Unde se procesează datele: implicit în afara UE. Pentru Europa e nevoie de un proiect aprobat, cu rezidența datelor în Europa.</>} />
            </div>
            <FormCheie firmaId={firma} furnizor={furnizor} />
          </Card>
        )}
        {!gestioneaza && !cheie && <Mesaj tip="info">Modulul îl poate conecta administratorul firmei.</Mesaj>}
      </div>
    </>
  );
}
