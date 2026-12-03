import Link from "next/link";
import { utilizatorCurent } from "@/lib/supabase/server";
import { Card, Titlu } from "@/components/ui";
import { FormFirma } from "./form-firma";
import { iesire } from "../login/actions";

const ROL: Record<string, string> = { admin_firma: "Administrator", operator: "Operator", consultant: "Consultant" };

export default async function Firme() {
  const { sb, user } = await utilizatorCurent();
  const { data: ap } = await sb
    .from("apartenente")
    .select("rol, firme(id, denumire, cui, stare_abonament, abonament_pana_la)")
    .eq("utilizator_id", user!.id)
    .is("revocat_la", null);
  const { data: eu } = await sb.from("utilizatori").select("este_admin_platforma").eq("id", user!.id).single();
  const firme = (ap ?? []) as unknown as { rol: string; firme: { id: string; denumire: string; cui: string; stare_abonament: string; abonament_pana_la: string } }[];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Titlu
        titlu="Firmele mele"
        subtitlu={user!.email ?? ""}
        actiune={
          <div className="flex gap-3 text-sm">
            {eu?.este_admin_platforma && <Link href="/admin" className="text-green-800 underline">Administrare platformă</Link>}
            <form action={iesire}><button className="text-stone-600 underline">Ieșire</button></form>
          </div>
        }
      />
      <div className="grid gap-5 md:grid-cols-2">
        <Card titlu="Alege firma">
          {firme.length === 0 ? (
            <p className="text-sm text-stone-600">Nu ai încă nicio firmă. Adaug-o pe prima, în dreapta.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {firme.map((f) => (
                <li key={f.firme.id}>
                  <Link href={`/f/${f.firme.id}`} className="flex items-center justify-between py-3 hover:text-green-800">
                    <span>
                      <span className="font-medium">{f.firme.denumire}</span>
                      <span className="block text-xs text-stone-500">CUI {f.firme.cui} · {ROL[f.rol]}</span>
                    </span>
                    {f.firme.stare_abonament === "expirat" && <span className="text-xs text-red-700">abonament expirat</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card titlu="Adaugă o firmă">
          <FormFirma />
        </Card>
      </div>
    </main>
  );
}
