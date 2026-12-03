"use client";
import { useActionState, useState } from "react";
import { creeazaFirma } from "./actions";
import { Buton, Camp, Mesaj, inputCls } from "@/components/ui";

export function FormFirma() {
  const [stare, actiune, inLucru] = useActionState(creeazaFirma, {});
  const [cui, setCui] = useState("");
  const [d, setD] = useState({ denumire: "", nrRegCom: "", adresa: "" });
  const [cautare, setCautare] = useState<"" | "caut" | "gasit" | "negasit">("");

  async function cauta() {
    setCautare("caut");
    const r = await fetch(`/api/anaf?cui=${encodeURIComponent(cui)}`).then((r) => r.json()).catch(() => null);
    if (r && !r.eroare) {
      setD({ denumire: r.denumire, nrRegCom: r.nrRegCom, adresa: r.adresa });
      setCautare("gasit");
    } else setCautare("negasit");
  }

  return (
    <form action={actiune} className="space-y-4">
      <Camp eticheta="CUI" ajutor="Scrie CUI-ul și apasă „Caută la ANAF”: denumirea, sediul și nr. de la Registrul Comerțului se completează singure.">
        <div className="flex gap-2">
          <input name="cui" value={cui} onChange={(e) => setCui(e.target.value)} required className={inputCls} placeholder="ex. RO12345678" />
          <Buton type="button" variant="secundar" onClick={cauta} disabled={!cui || cautare === "caut"}>
            {cautare === "caut" ? "Caut…" : "Caută la ANAF"}
          </Buton>
        </div>
      </Camp>
      {cautare === "negasit" && <Mesaj tip="atentie">ANAF nu a răspuns sau CUI-ul nu a fost găsit. Completează datele manual.</Mesaj>}
      <Camp eticheta="Denumire">
        <input name="denumire" value={d.denumire} onChange={(e) => setD({ ...d, denumire: e.target.value })} required className={inputCls} />
      </Camp>
      <Camp eticheta="Nr. Registrul Comerțului">
        <input name="nr_reg_com" value={d.nrRegCom} onChange={(e) => setD({ ...d, nrRegCom: e.target.value })} className={inputCls} />
      </Camp>
      <Camp eticheta="Sediu social">
        <input name="sediu" value={d.adresa} onChange={(e) => setD({ ...d, adresa: e.target.value })} className={inputCls} />
      </Camp>
      {stare.eroare && <Mesaj tip="eroare">{stare.eroare}</Mesaj>}
      <Buton type="submit" disabled={inLucru}>Adaugă firma</Buton>
    </form>
  );
}
