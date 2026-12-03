export const kg = (v: number | string | null | undefined) =>
  v == null ? "—" : Number(v).toLocaleString("ro-RO", { maximumFractionDigits: 2 }) + " kg";
export const lei = (v: number | string | null | undefined) =>
  v == null ? "—" : Number(v).toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " lei";
export const data = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString("ro-RO") : "—";
export const luna = (v: string) =>
  new Date(v).toLocaleDateString("ro-RO", { month: "long", year: "numeric" });
// Data (AAAA-LL-ZZ) peste n zile de azi.
export const dupaZile = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
