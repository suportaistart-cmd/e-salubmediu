import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { kg, lei } from "@/lib/format";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { FormTomberoane } from "./form-tomberoane";
import { stergeTomberoane } from "./actions";

const numeTip: Record<string, string> = { reziduale: "Reziduale", reciclabile: "Reciclabile", biodegradabile: "Biodeșeuri" };

export default async function Tomberoane({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ luna?: string }> }) {
  const { firma } = await params;
  const q = (await searchParams).luna;
  const luna = q && /^\d{4}-\d{2}$/.test(q) ? q : new Date().toISOString().slice(0, 7);
  const { sb } = await contextFirma(firma);
  const [{ data: randuri }, { data: puncte }, { data: tarife }, { data: corelare }, { data: subDecl }] = await Promise.all([
    sb.from("tomberoane_lunare").select("*, puncte_lucru(denumire), tarife_firma(denumire)").eq("firma_id", firma).eq("luna", `${luna}-01`).order("adaugat_la"),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma),
    sb.from("tarife_firma").select("id, categorie, denumire, tarif, unitate, valabil_de_la, puncte_lucru(denumire)").eq("firma_id", firma).order("valabil_de_la", { ascending: false }),
    sb.rpc("corelare_tomberoane", { p_firma: firma, p_luna: `${luna}-01` }),
    sb.rpc("tomberoane_sub_declaratie", { p_firma: firma, p_luna: `${luna}-01` }),
  ]);
  type S = { punct_lucru_id: string; cod_deseu: string; bifat_kg: number; declarat_kg: number };
  const sub = (subDecl ?? []) as S[];
  type C = { punct_lucru_id: string; categorie: string; kg_bifat: number; kg_norma_luna: number | null; sub_norma: boolean | null };
  const numePunct = new Map((puncte ?? []).map((x) => [x.id, x.denumire]));
  const cor = (corelare ?? []) as C[];
  // Referința clasei de activitate (Anexa 5 ADI), pentru punctele cu tomberoane bifate în lună.
  const puncteLuna = [...new Set(((randuri ?? []) as { punct_lucru_id: string }[]).map((x) => x.punct_lucru_id))];
  const referinte = await Promise.all(puncteLuna.map(async (id) => {
    const { data } = await sb.rpc("referinta_punct", { p_punct: id });
    return { id, ref: ((data ?? []) as { clasa: string; cod: string; rez_mc: number; rec_mc: number | null }[])[0] };
  }));
  type R = { id: string; punct_lucru_id: string; volum_l: number; nr_containere: number; frecventa: string; nr_ridicari: number; tarif: number; unitate: string;
    densitate_kg_m3: number; mc: number; kg: number; valoare: number; valoare_separare_corecta: number; separare_incorecta: boolean; puncte_lucru: { denumire: string } | null;
    fractie: string | null; tarife_firma: { denumire: string | null } | null };
  type T = { id: string; categorie: string | null; denumire: string | null; tarif: number; unitate: string; valabil_de_la: string; puncte_lucru: { denumire: string } | null };
  const descriere = (t: T) => `${lei(t.tarif)}/${t.unitate === "tona" ? "t" : "m³"}${t.puncte_lucru ? ` (${t.puncte_lucru.denumire})` : ""}, din ${t.valabil_de_la.slice(0, 7)}`;
  // HAG 34 ADI Dobrogea: biodeșeul se colectează separat, dar se plătește cu tariful rezidualelor.
  const optiuni = ((tarife ?? []) as unknown as T[]).flatMap((t) => [
    { id: t.id, nume: `${t.categorie ? numeTip[t.categorie] : t.denumire}: ${descriere(t)}` },
    ...(t.categorie === "reziduale" ? [{ id: `${t.id}|biodegradabile`, nume: `Biodeșeuri, cu tariful rezidualelor: ${descriere(t)}` }] : []),
  ]);
  const rs = (randuri ?? []) as unknown as R[];
  const total = rs.reduce((s, r) => s + Number(r.valoare), 0);
  const totalCorect = rs.reduce((s, r) => s + Number(r.valoare_separare_corecta), 0);
  const [a, m] = luna.split("-").map(Number);
  const alta = (d: number) => { const x = new Date(a, m - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };

  return (
    <>
      <Titlu titlu="Tomberoane pe lună" subtitlu="Bifează lunar ce containere ai predat și cât de des s-au ridicat. Platforma calculează valoarea în lei după tariful tău." />
      <div className="space-y-5">
        {sub.map((x) => (
          <Mesaj key={x.punct_lucru_id + x.cod_deseu} tip="atentie">
            {numePunct.get(x.punct_lucru_id)}: ai bifat la {({ "20 03 01": "reziduale", "15 01 06": "reciclabile", "20 01 08": "biodeșeuri" } as Record<string, string>)[x.cod_deseu] ?? x.cod_deseu} {kg(x.bifat_kg)}, mai puțin decât ai declarat ({kg(x.declarat_kg)}).
            Plătești în continuare cât ai declarat, iar în registru rămâne cantitatea declarată, până depui o declarație rectificativă.{" "}
            <Link className="underline" href={`/f/${firma}/declaratie?an=${luna.slice(0, 4)}&punct=${x.punct_lucru_id}&de_la=${luna}`}>Fă rectificativa de la {luna}</Link>
          </Mesaj>
        ))}
        <Card titlu={`Luna ${luna}`} actiune={<span className="flex gap-3 text-sm"><Link className="text-green-800 underline" href={`?luna=${alta(-1)}`}>‹ luna anterioară</Link><Link className="text-green-800 underline" href={`?luna=${alta(1)}`}>luna următoare ›</Link></span>}>
          {rs.length === 0 ? <p className="text-sm text-stone-600">Nimic bifat pentru această lună.</p> : (
            <Tabel cap={["Punct", "Tip de deșeu", "Container", "Frecvență", "Ridicări", "m³", "kg", "Tarif", "Separare corectă", "Separare incorectă (2 ×)", ""]}>
              {rs.map((r) => (
                <tr key={r.id}>
                  <td className="px-2 py-2">{r.puncte_lucru?.denumire}</td>
                  <td className="px-2 py-2">{r.fractie ? numeTip[r.fractie] : r.tarife_firma?.denumire}</td>
                  <td className="px-2 py-2">{r.nr_containere} × {r.volum_l} l</td>
                  <td className="px-2 py-2">{r.frecventa}</td>
                  <td className="px-2 py-2 tabular-nums">{Number(r.nr_ridicari).toLocaleString("ro-RO")}</td>
                  <td className="px-2 py-2 tabular-nums">{Number(r.mc).toLocaleString("ro-RO")}</td>
                  <td className="px-2 py-2 tabular-nums" title={`${r.densitate_kg_m3} kg/m³`}>{kg(r.kg)}</td>
                  <td className="px-2 py-2 tabular-nums">{lei(r.tarif)}/{r.unitate === "tona" ? "t" : "m³"}</td>
                  <td className={`px-2 py-2 tabular-nums ${r.separare_incorecta ? "text-stone-400" : "font-medium"}`}>{lei(r.valoare_separare_corecta)}</td>
                  <td className={`px-2 py-2 tabular-nums ${r.separare_incorecta ? "font-medium text-red-800" : "text-stone-400"}`}>{lei(Number(r.valoare_separare_corecta) * 2)}{r.separare_incorecta && <span className="block text-xs">constatată</span>}</td>
                  <td className="px-2 py-2"><form action={stergeTomberoane.bind(null, firma, r.id)}><button className="text-xs text-red-700 underline">Șterge</button></form></td>
                </tr>
              ))}
              <tr><td colSpan={8} className="px-2 py-2 text-right font-medium">Total lună{total !== totalCorect && ` (de plată ${lei(total)})`}</td><td className="px-2 py-2 tabular-nums font-semibold">{lei(totalCorect)}</td><td className="px-2 py-2 tabular-nums font-semibold">{lei(totalCorect * 2)}</td><td /></tr>
            </Tabel>
          )}
          <p className="mt-3 text-sm">Declarația de impunere pe formularul UAT (model Murfatlar, HCL 98/19.08.2026), pe anul {a}:{" "}
            {(puncte ?? []).map((x) => <Link key={x.id} className="mr-3 text-green-800 underline" href={`/f/${firma}/tomberoane/declaratie?punct=${x.id}&an=${a}`}>{x.denumire}</Link>)}</p>
          <p className="mt-2 text-xs text-stone-500">m³ = volumul containerului × containere × ridicări. Lei = prețul pe golire (volum × tarif) × containere × ridicări (la lei/t: m³ × densitate / 1000 × tarif). La separare incorectă constatată, taxa e de 2 ori tariful (HAG 34 ADI Dobrogea, art. 52 alin. (6) din Legea 101/2006). Tarife fără TVA.</p>
        </Card>
        {referinte.length > 0 && (
          <Card titlu="Față de clasa activității (Anexa 5 ADI, informativ)">
            <Tabel cap={["Punct", "Clasa", "Fracție", "m³ bifați în lună", "Referința clasei (m³/lună)", ""]}>
              {referinte.flatMap(({ id, ref }) => (["rezidual", "reciclabile"] as const).map((fr) => {
                const bifat = rs.filter((x) => x.punct_lucru_id === id && (fr === "rezidual" ? x.fractie === "reziduale" || x.fractie === "biodegradabile" : x.fractie === "reciclabile"))
                  .reduce((t, x) => t + Number(x.mc), 0);
                const refMc = ref ? (fr === "rezidual" ? ref.rez_mc : ref.rec_mc) : null;
                return (
                  <tr key={id + fr}>
                    <td className="px-2 py-2">{numePunct.get(id)}</td>
                    <td className="px-2 py-2">{ref ? `${ref.clasa} (${ref.cod})` : "—"}</td>
                    <td className="px-2 py-2">{fr === "rezidual" ? "Rezidual, inclusiv bio" : "Reciclabile"}</td>
                    <td className="px-2 py-2 tabular-nums">{bifat.toLocaleString("ro-RO", { maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-2 tabular-nums">{refMc != null ? Number(refMc).toLocaleString("ro-RO", { maximumFractionDigits: 2 }) : "—"}</td>
                    <td className="px-2 py-2">{!ref ? <Link className="text-xs text-green-800 underline" href={`/f/${firma}/puncte/${id}`}>alege activitatea</Link>
                      : refMc == null ? "" : bifat < Number(refMc) ? <span className="rounded bg-amber-100 px-1 text-xs text-amber-900">sub referință</span>
                      : <span className="text-xs text-green-800">în regulă</span>}</td>
                  </tr>
                );
              }))}
            </Tabel>
          </Card>
        )}
        {cor.length > 0 && (
          <Card titlu="Corelarea cu specificul activității">
            <Tabel cap={["Punct", "Fracție", "kg bifate în lună", "Minim după normă (pe lună)", ""]}>
              {cor.map((c) => (
                <tr key={c.punct_lucru_id + c.categorie}>
                  <td className="px-2 py-2">{numePunct.get(c.punct_lucru_id)}</td>
                  <td className="px-2 py-2">{numeTip[c.categorie]}</td>
                  <td className="px-2 py-2 tabular-nums">{kg(c.kg_bifat)}</td>
                  <td className="px-2 py-2 tabular-nums">{c.kg_norma_luna != null ? kg(c.kg_norma_luna) : "—"}</td>
                  <td className="px-2 py-2">{c.kg_norma_luna == null ? <span className="text-xs text-stone-500">calculează declarația anului</span>
                    : c.sub_norma ? <span className="rounded bg-red-100 px-1 text-xs text-red-900">sub normă</span>
                    : <span className="text-xs text-green-800">în regulă</span>}</td>
                </tr>
              ))}
            </Tabel>
            <p className="mt-2 text-xs text-stone-500">Minimul = cantitatea pe fracție după indicatorii punctului de lucru și norma UAT (din declarația calculată pe anul {a}), împărțită la 12. kg bifate = m³ × densitatea fracției.</p>
          </Card>
        )}
        <Card titlu="Adaugă">
          {optiuni.length === 0
            ? <p className="text-sm text-stone-600">Introdu întâi tarifele firmei la <Link className="text-green-800 underline" href={`/f/${firma}/tarife`}>Tarife</Link>.</p>
            : <FormTomberoane firmaId={firma} luna={luna} puncte={puncte ?? []} tarife={optiuni} />}
        </Card>
      </div>
    </>
  );
}
