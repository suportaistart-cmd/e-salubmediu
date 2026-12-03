import { NextResponse } from "next/server";
import { cautaFirmaAnaf } from "@/lib/anaf";
import { utilizatorCurent } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const { user } = await utilizatorCurent();
  if (!user) return NextResponse.json({ eroare: "neautentificat" }, { status: 401 });
  const cui = new URL(req.url).searchParams.get("cui") ?? "";
  const firma = await cautaFirmaAnaf(cui);
  return NextResponse.json(firma ?? { eroare: "ANAF nu a răspuns sau CUI-ul nu există. Completează manual." });
}
