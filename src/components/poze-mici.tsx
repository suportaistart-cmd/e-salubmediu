"use client";
import { useEffect } from "react";
import { POZA_MAX_OCTETI, POZA_MAX_PX } from "@/lib/limite";

// Orice poză aleasă într-un câmp de fișier din platformă se micșorează în browser
// înainte de trimitere: latura lungă de cel mult 1600 px, JPEG. PDF-urile rămân neschimbate.
async function micsoreaza(f: File): Promise<File> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, POZA_MAX_PX / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= POZA_MAX_OCTETI) return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  }
  throw new Error("prea mare");
}

export function PozeMici() {
  useEffect(() => {
    async function laSchimbare(e: Event) {
      const input = e.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "file" || !input.files?.length) return;
      const fisiere = [...input.files];
      // „fisier-pregatit” anunță formularul că fișierul final (micșorat) e în câmp.
      const gata = () => input.dispatchEvent(new Event("fisier-pregatit"));
      if (!fisiere.some((f) => f.type.startsWith("image/"))) return gata();
      // Formularul nu se poate trimite cât timp poza se pregătește.
      input.setCustomValidity("Se pregătește poza…");
      try {
        const dt = new DataTransfer();
        for (const f of fisiere) dt.items.add(f.type.startsWith("image/") ? await micsoreaza(f) : f);
        input.files = dt.files;
        input.setCustomValidity("");
        gata();
      } catch {
        input.value = "";
        input.setCustomValidity("");
        alert("Poza nu a putut fi micșorată. Fă o poză nouă sau încarcă documentul ca PDF.");
      }
    }
    document.addEventListener("change", laSchimbare, true);
    return () => document.removeEventListener("change", laSchimbare, true);
  }, []);
  return null;
}
