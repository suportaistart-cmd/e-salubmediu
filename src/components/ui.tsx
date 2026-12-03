import Link from "next/link";

export function Card({ titlu, children, actiune }: { titlu?: string; children: React.ReactNode; actiune?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      {(titlu || actiune) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {titlu && <h2 className="text-base font-semibold">{titlu}</h2>}
          {actiune}
        </div>
      )}
      {children}
    </section>
  );
}

export function Titlu({ titlu, subtitlu, actiune }: { titlu: string; subtitlu?: string; actiune?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{titlu}</h1>
        {subtitlu && <p className="mt-1 text-sm text-stone-600">{subtitlu}</p>}
      </div>
      {actiune}
    </div>
  );
}

export function Camp({ eticheta, ajutor, children }: { eticheta: string; ajutor?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{eticheta}</span>
      <div className="mt-1">{children}</div>
      {ajutor && <span className="mt-1 block text-xs text-stone-500">{ajutor}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/20";

export function Buton({ children, variant = "principal", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "principal" | "secundar" }) {
  const cls =
    variant === "principal"
      ? "bg-green-800 text-white hover:bg-green-900"
      : "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50";
  return (
    <button {...p} className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 ${cls} ${p.className ?? ""}`}>
      {children}
    </button>
  );
}

export function LinkButon({ href, children, variant = "secundar" }: { href: string; children: React.ReactNode; variant?: "principal" | "secundar" }) {
  const cls =
    variant === "principal"
      ? "bg-green-800 text-white hover:bg-green-900"
      : "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50";
  return (
    <Link href={href} className={`inline-block rounded-lg px-4 py-2 text-sm font-medium ${cls}`}>
      {children}
    </Link>
  );
}

export function Mesaj({ tip = "info", children }: { tip?: "info" | "eroare" | "ok" | "atentie"; children: React.ReactNode }) {
  const cls = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    eroare: "border-red-200 bg-red-50 text-red-900",
    ok: "border-green-200 bg-green-50 text-green-900",
    atentie: "border-amber-200 bg-amber-50 text-amber-900",
  }[tip];
  return <div className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

export function Tabel({ cap, children }: { cap: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-left text-stone-500">
            {cap.map((c) => (
              <th key={c} className="px-2 py-2 font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">{children}</tbody>
      </table>
    </div>
  );
}
