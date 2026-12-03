// Completare după CUI din serviciul public ANAF (verificarea plătitorilor de TVA).
// Dacă serviciul nu răspunde, datele se introduc manual.
export type DateFirma = { cui: string; denumire: string; adresa: string; nrRegCom: string; codCaen: string };

export function curataCui(cui: string) {
  return cui.replace(/\s/g, "").replace(/^RO/i, "");
}

export async function cautaFirmaAnaf(cui: string): Promise<DateFirma | null> {
  const nr = Number(curataCui(cui));
  if (!Number.isInteger(nr) || nr <= 0) return null;
  const azi = new Date().toISOString().slice(0, 10);
  try {
    const r = await fetch("https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ cui: nr, data: azi }]),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!r.ok) return null;
    const j = await r.json();
    const g = j?.found?.[0]?.date_generale;
    if (!g) return null;
    return {
      cui: String(g.cui ?? nr),
      denumire: g.denumire ?? "",
      adresa: g.adresa ?? "",
      nrRegCom: g.nrRegCom ?? "",
      codCaen: g.cod_CAEN ?? "",
    };
  } catch {
    return null;
  }
}
