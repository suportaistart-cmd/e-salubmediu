// Regulile de dovadă din dosar. Doar semnalează ce lipsește: nu blochează nimic și nu confirmă plăți.

export type Autorizatie = { colector_id: string; numar: string; emitent: string | null; valabil_de_la: string | null; valabil_pana_la: string; coduri_deseuri: string[]; document_link: string | null };
type ContractPredare = { tip: string; data: string; valabil_pana_la: string | null } | null;

export const autorizatieLaData = (autorizatii: Autorizatie[], colector: string | null, cod: string, data: string) =>
  autorizatii.find((a) => a.colector_id === colector && a.coduri_deseuri.includes(cod) &&
    (!a.valabil_de_la || a.valabil_de_la <= data) && a.valabil_pana_la >= data) ?? null;

// Predare cu document (aviz, Anexa 3, factură). Deșeul luat de operatorul UAT are nevoie doar de document;
// pe contract separat trebuie și contractul, și autorizația colectorului, valabile la data predării.
export function lipsuriPredare(p: { data: string; document_id: string | null }, contract: ContractPredare, autorizatie: Autorizatie | null): string[] {
  const l: string[] = [];
  if (!p.document_id) l.push("copia documentului de predare");
  if (contract?.tip === "operator_uat") return l;
  if (!contract) l.push("contractul cu colectorul");
  else if (contract.data > p.data || (contract.valabil_pana_la && contract.valabil_pana_la < p.data)) l.push("contract valabil la data predării");
  if (!autorizatie) l.push("autorizația colectorului pentru acest cod, valabilă la data predării");
  return l;
}

// Deșeuri municipale prin operatorul UAT: decizia de impunere și dovada plății.
export function lipsuriMunicipal(decizie: { document_id: string | null } | null, plati: { document_id: string | null }[]): string[] {
  const l: string[] = [];
  if (!decizie) l.push("decizia de impunere");
  else if (!decizie.document_id) l.push("copia deciziei de impunere");
  if (!plati.some((p) => p.document_id)) l.push(plati.length ? "copia dovezii de plată" : "dovada plății");
  return l;
}
