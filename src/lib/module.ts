import type { contextFirma } from "@/lib/firma";
// Modulele pe care firma le activează după activitatea ei. DDD e activ implicit: privește orice firmă cu spații.
export type CodModul = "ddd" | "periculoase" | "uleiuri" | "risipa" | "autorizatie_mediu" | "medicale";

export const MODULE: { cod: CodModul; cale: string; nume: string; cine: string; fisa: string; implicit: boolean }[] = [
  { cod: "ddd", cale: "ddd", nume: "Dezinsecție și deratizare (DDD)", cine: "Orice firmă care deține sau folosește spații.", fisa: "ddd", implicit: true },
  { cod: "periculoase", cale: "periculoase", nume: "Deșeuri periculoase", cine: "Firmele care generează deșeuri cu cod marcat cu * (uleiuri, ambalaje contaminate, baterii, vopsele etc.).", fisa: "periculoase", implicit: false },
  { cod: "uleiuri", cale: "uleiuri", nume: "Uleiuri uzate", cine: "Firmele care generează uleiuri uzate (coduri 13 xx xx), de exemplu service-uri auto sau parcuri auto proprii.", fisa: "uleiuri", implicit: false },
  { cod: "risipa", cale: "risipa", nume: "Risipa alimentară", cine: "Operatorii din lanțul agroalimentar: restaurante, cantine, catering, magazine alimentare, producători.", fisa: "risipa", implicit: false },
  { cod: "medicale", cale: "medicale", nume: "Deșeuri medicale și veterinare", cine: "Cabinete medicale, stomatologice, laboratoare, cabinete de înfrumusețare corporală, cabinete veterinare (coduri 18 xx xx).", fisa: "medicale", implicit: false },
  { cod: "autorizatie_mediu", cale: "autorizatie", nume: "Autorizația de mediu", cine: "Firmele cu activități pentru care APM a emis autorizație de mediu.", fisa: "autorizatie", implicit: false },
];

export async function moduleActive(sb: Awaited<ReturnType<typeof contextFirma>>["sb"], firmaId: string): Promise<Set<CodModul>> {
  const { data } = await sb.from("module_firma").select("modul, activ").eq("firma_id", firmaId);
  const setate = new Map<string, boolean>((data ?? []).map((m: { modul: string; activ: boolean }) => [m.modul, m.activ]));
  return new Set(MODULE.filter((m) => setate.get(m.cod) ?? m.implicit).map((m) => m.cod));
}
