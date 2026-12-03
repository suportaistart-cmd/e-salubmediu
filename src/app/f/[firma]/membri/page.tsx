import { contextFirma } from "@/lib/firma";
import { Card, Tabel, Titlu } from "@/components/ui";
import { FormInvitatie, FormPersoana } from "./forms";
import { puncteOperator, revoca } from "./actions";

const ROL: Record<string, string> = { admin_firma: "Administrator", operator: "Operator", consultant: "Consultant" };

export default async function Membri({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, rol, user } = await contextFirma(firma);
  const [{ data: membri }, { data: puncte }, { data: persoane }] = await Promise.all([
    sb.rpc("membri_firma", { p_firma: firma }),
    sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma),
    sb.from("persoane_firma").select("id, rol, nume, functie, document_numire_id").eq("firma_id", firma),
  ]);
  type M = { apartenenta_id: string; utilizator_id: string; nume: string; email: string; rol: string; puncte_lucru_permise: string[] | null };
  const admin = rol === "admin_firma";
  return (
    <>
      <Titlu titlu="Utilizatori și persoane desemnate" />
      <div className="space-y-5">
        <Card titlu="Cine lucrează în firmă">
          <Tabel cap={["Nume", "Rol", "Puncte de lucru", ""]}>
            {((membri ?? []) as M[]).map((m) => (
              <tr key={m.apartenenta_id}>
                <td className="px-2 py-2">{m.nume || m.email}<span className="block text-xs text-stone-500">{m.email}</span></td>
                <td className="px-2 py-2">{ROL[m.rol]}</td>
                <td className="px-2 py-2">
                  {m.rol !== "operator" ? "Toate" : admin ? (
                    <form action={puncteOperator.bind(null, firma, m.apartenenta_id)} className="flex flex-wrap items-center gap-2">
                      {(puncte ?? []).map((p) => (
                        <label key={p.id} className="flex items-center gap-1 text-xs">
                          <input type="checkbox" name="puncte" value={p.id} defaultChecked={!m.puncte_lucru_permise || m.puncte_lucru_permise.includes(p.id)} /> {p.denumire}
                        </label>
                      ))}
                      <button className="text-xs underline">Salvează</button>
                    </form>
                  ) : m.puncte_lucru_permise ? `${m.puncte_lucru_permise.length} puncte` : "Toate"}
                </td>
                <td className="px-2 py-2 text-right">
                  {admin && m.utilizator_id !== user.id && (
                    <form action={revoca.bind(null, firma, m.apartenenta_id)}><button className="text-xs text-red-700 underline">Revocă accesul</button></form>
                  )}
                </td>
              </tr>
            ))}
          </Tabel>
        </Card>
        {admin && <Card titlu="Invită pe cineva"><FormInvitatie firmaId={firma} /></Card>}
        <Card titlu="Persoane desemnate (apar în dosarul de control)">
          <ul className="mb-4 text-sm">
            {(persoane ?? []).map((p) => (
              <li key={p.id} className="py-1">{p.rol === "responsabil_deseuri" ? "Responsabil deșeuri" : "Reprezentant legal"}: <b>{p.nume}</b>{p.functie && `, ${p.functie}`} {p.document_numire_id ? "· decizie încărcată" : ""}</li>
            ))}
          </ul>
          <FormPersoana firmaId={firma} />
        </Card>
      </div>
    </>
  );
}
