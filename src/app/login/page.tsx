import { FormLogin } from "./form";

export default async function Login({ searchParams }: { searchParams: Promise<{ inapoi?: string }> }) {
  const { inapoi } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6">
        <p className="text-sm font-semibold text-green-800">SalubMediu</p>
        <h1 className="mt-1 text-2xl font-semibold">Declarația, evidența deșeurilor și dosarul de control</h1>
        <p className="mt-2 text-sm text-stone-600">Pentru firmele din județul Constanța și consultanții lor de mediu.</p>
      </div>
      <FormLogin inapoi={inapoi ?? "/"} />
    </main>
  );
}
