import Link from "next/link";
import { redirect } from "next/navigation";
import { utilizatorCurent } from "@/lib/supabase/server";
import { Mesaj } from "@/components/ui";

export default async function Invitatie({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { sb, user } = await utilizatorCurent();
  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 space-y-4">
        <h1 className="text-xl font-semibold">Ai fost invitat în SalubMediu</h1>
        <p className="text-sm text-stone-600">Intră în cont sau creează unul, cu adresa de e-mail la care ai primit invitația.</p>
        <Link className="inline-block rounded-lg bg-green-800 px-4 py-2 text-sm text-white" href={`/login?inapoi=/invitatie/${token}`}>Continuă</Link>
      </main>
    );
  }
  const { data, error } = await sb.rpc("accepta_invitatie", { p_token: token });
  if (!error) redirect(`/f/${data}`);
  return <main className="mx-auto max-w-md px-4 py-16"><Mesaj tip="eroare">{error.message}</Mesaj></main>;
}
