import Link from "next/link";
import { Titlu } from "@/components/ui";

function L({ firma, f, children }: { firma: string; f: string; children: React.ReactNode }) {
  return <Link href={`/f/${firma}/ghid/${f}`} className="font-medium text-green-800 underline">{children}</Link>;
}

// Ghidul: o singură pagină de text; cuvintele subliniate duc la fișa obligației, cu ce e de făcut și unde.
export default async function Ghid({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  return (
    <>
      <Titlu titlu="Ghid: obligațiile firmei pentru deșeuri și salubrizare" subtitlu="Apasă pe cuvintele subliniate: fiecare duce la fișa cu ce e de făcut, temeiul legal, termenul și locul din platformă." />
      <article className="max-w-3xl space-y-4 rounded-xl border border-stone-200 bg-white p-6 text-[15px] leading-7 shadow-sm">
        <p>
          Orice firmă care produce deșeuri are câteva obligații de bază. Pentru deșeurile municipale încheie{" "}
          <L firma={firma} f="contract">contractul cu operatorul de salubrizare</L>; dacă nu are contract, plătește taxa specială pe baza{" "}
          <L firma={firma} f="declaratie">declarației de impunere la UAT</L>. Deșeurile se <L firma={firma} f="colectare-separata">colectează separat</L>, fiecare cu{" "}
          <L firma={firma} f="codificare">codul lui</L>, și se predau <L firma={firma} f="predare-autorizati">doar operatorilor autorizați</L>.
        </p>
        <p>
          Tot ce se predă intră în <L firma={firma} f="evidenta">evidența lunară a deșeurilor</L>, care se raportează la APM până la 15 martie.
          Când deșeurile nepericuloase pleacă printr-un contract separat, transportul e însoțit de{" "}
          <L firma={firma} f="anexa-3">formularul de încărcare-descărcare (Anexa 3)</L>.
        </p>
        <p>
          Firma care deține spații asigură periodic <L firma={firma} f="ddd">dezinsecția și deratizarea</L>, cu un operator licențiat ANRSC.
        </p>
        <p>
          Unele obligații depind de activitate. Cine generează <L firma={firma} f="periculoase">deșeuri periculoase</L> are nevoie de caracterizarea lor și
          de formularele de transport; cine generează <L firma={firma} f="uleiuri">uleiuri uzate</L> le raportează anual la APM. Cabinetele medicale și stomatologice au reguli proprii pentru{" "}
          <L firma={firma} f="medicale">deșeurile medicale</L>; cabinetele veterinare urmează regulile generale și pe cele pentru deșeuri periculoase. Restaurantele, cantinele
          și magazinele alimentare raportează măsurile împotriva <L firma={firma} f="risipa">risipei alimentare</L>. Activitățile cu{" "}
          <L firma={firma} f="autorizatie">autorizație de mediu</L> cer viza anuală și o <L firma={firma} f="persoana">persoană desemnată pentru deșeuri</L>, instruită.
        </p>
        <p>
          Față de <L firma={firma} f="afm">Fondul pentru mediu</L>, firma care doar predă deșeuri nu are declarație proprie; obligațiile apar la vânzarea
          deșeurilor sau la introducerea pe piață a produselor ambalate.
        </p>
        <p className="text-sm text-stone-500">
          De la 11 iulie 2026, ANPM a devenit ANMAP (Agenția Națională pentru Mediu și Arii Protejate); agențiile județene funcționează ca direcții
          județene ale ANMAP. În platformă le numim în continuare APM.
        </p>
      </article>
    </>
  );
}
