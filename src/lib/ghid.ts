// Fișele ghidului: ce trebuie făcut, de cine, pe ce temei, până când și unde se face în platformă.
// „verificat” = textul citit la sursă (lege consolidată sau copie a ei); „neverificat” = doar surse secundare.
export type Fisa = {
  titlu: string;
  ce: string[];
  cine: string;
  temei: string;
  termen: string;
  unde: string;
  verificat: "verificat" | "neverificat";
  sursa?: string;
  platforma?: { cale: string; text: string };
};

export const FISE: Record<string, Fisa> = {
  declaratie: {
    titlu: "Declarația de impunere la UAT (taxa de salubrizare)",
    ce: [
      "Dacă firma nu are contract cu operatorul de salubrizare, plătește taxa specială stabilită de consiliul local.",
      "Depune declarația de impunere la UAT și o rectificativă la orice schimbare a datelor.",
      "Păstrează declarația înregistrată, decizia de impunere și dovezile plății.",
    ],
    cine: "Orice firmă care generează deșeuri municipale în UAT, fără contract cu operatorul de salubrizare.",
    temei: "Legea 101/2006, art. 26 alin. (1)–(2); hotărârea consiliului local (HCL) privind taxa.",
    termen: "Cel stabilit în HCL (la Municipiul Constanța: 30 de zile de la apariția obligației).",
    unde: "Serviciul de taxe al UAT (la Constanța: SPIT, inclusiv online prin eTax).",
    verificat: "verificat",
    sursa: "https://legeaz.net/legea-salubrizarii-localitatilor-legea-101-2006/art-26-finantarea-serviciilor-de-salubrizare",
    platforma: { cale: "/declaratie", text: "Declarația de impunere" },
  },
  contract: {
    titlu: "Contractul cu operatorul de salubrizare",
    ce: ["Serviciul de salubrizare se prestează numai pe bază de contract între operator și utilizator.", "Plata se face prin tarif, conform contractului."],
    cine: "Orice firmă care generează deșeuri municipale.",
    temei: "Legea 101/2006, art. 26 alin. (1) lit. b) și alin. (2) lit. a).",
    termen: "Înainte de începerea activității la punctul de lucru.",
    unde: "La operatorul de salubrizare al UAT.",
    verificat: "verificat",
    sursa: "https://legeaz.net/legea-salubrizarii-localitatilor-legea-101-2006/art-26-finantarea-serviciilor-de-salubrizare",
    platforma: { cale: "/contracte", text: "Contracte și colectori" },
  },
  "colectare-separata": {
    titlu: "Colectarea separată a deșeurilor",
    ce: [
      "Deșeurile se colectează separat și nu se amestecă cu alte deșeuri.",
      "Colectare separată cel puțin pentru hârtie, metal, plastic și sticlă.",
      "Colectarea se face după sistemul stabilit de UAT (la Murfatlar: rezidual, reciclabil, biodegradabil).",
    ],
    cine: "Orice firmă care produce sau deține deșeuri.",
    temei: "OUG 92/2021, art. 16 alin. (1), art. 17 alin. (3); Regulamentul-cadru ANRSC (Ord. 82/2015), art. 17 alin. (1), art. 30.",
    termen: "Permanent.",
    unde: "La punctul de lucru, cu recipientele stabilite cu operatorul.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor",
    platforma: { cale: "/puncte", text: "Puncte de lucru (tomberoanele pe categorii)" },
  },
  codificare: {
    titlu: "Clasificarea și codificarea deșeurilor",
    ce: ["Fiecare deșeu primește codul din Lista europeană a deșeurilor (6 cifre; cele periculoase au *)."],
    cine: "Orice firmă care produce sau deține deșeuri.",
    temei: "OUG 92/2021, art. 8 alin. (1).",
    termen: "La fiecare deșeu generat.",
    unde: "În evidența firmei.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor",
    platforma: { cale: "/predari", text: "Predări (codul se alege la fiecare predare)" },
  },
  evidenta: {
    titlu: "Evidența gestiunii deșeurilor și raportarea la APM",
    ce: [
      "Evidență lunară, cronologică, pe fiecare cod de deșeu (HG 856/2002, Anexa 1).",
      "Transmiterea anuală la APM, electronic, în sistemul ANMAP (fosta ANPM).",
      "Evidența se păstrează cel puțin 3 ani.",
    ],
    cine: "Orice firmă care produce deșeuri.",
    temei: "OUG 92/2021, art. 48 alin. (1) și (5); HG 856/2002, Anexa 1. Amendă 40.000–60.000 lei (art. 62 alin. (1) lit. a)).",
    termen: "15 martie, pentru anul anterior.",
    unde: "APM Constanța (direcția județeană a ANMAP), în sistemul electronic.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor",
    platforma: { cale: "/evidenta", text: "Evidența deșeurilor" },
  },
  "predare-autorizati": {
    titlu: "Predarea doar la operatori autorizați",
    ce: ["Deșeurile se tratează prin mijloace proprii sau se predau unui operator economic autorizat.", "Abandonarea și eliminarea deșeurilor în afara spațiilor autorizate sunt interzise."],
    cine: "Orice firmă care produce sau deține deșeuri.",
    temei: "OUG 92/2021, art. 20 alin. (3)–(4), art. 23 alin. (1).",
    termen: "La fiecare predare.",
    unde: "Cu operatorul UAT sau cu colectori cu autorizație de mediu valabilă pe cod.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor",
    platforma: { cale: "/contracte", text: "Contracte și colectori" },
  },
  "anexa-3": {
    titlu: "Formularul de încărcare-descărcare (Anexa 3)",
    ce: [
      "Transportul deșeurilor nepericuloase e însoțit de formularul de încărcare-descărcare, în 3 exemplare (expeditor, transportator, destinatar).",
      "Formularul se prezintă la control.",
      "Nu e necesar când deșeul municipal e ridicat de operatorul de salubrizare autorizat.",
    ],
    cine: "Firmele care predau deșeuri nepericuloase prin contracte separate.",
    temei: "HG 1061/2008, art. 19–22; excepția: art. 23 alin. (1).",
    termen: "La fiecare transport.",
    unde: "Se completează și se semnează de expeditor, transportator și destinatar.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/hg-1061-2008-transportul-deseurilor-periculoase-si-nepericuloase",
    platforma: { cale: "/predari", text: "Predări (Anexa 3 se generează singură)" },
  },
  ddd: {
    titlu: "Dezinsecția și deratizarea (DDD)",
    ce: [
      "Dezinsecție trimestrial în spațiile închise (lunar la profil alimentar).",
      "Deratizare cel puțin o dată pe semestru (trimestrial la profil alimentar).",
      "Dezinfecția se face doar la cerere.",
      "Lucrarea o face un operator licențiat ANRSC; dovada e procesul-verbal.",
    ],
    cine: "Orice persoană juridică ce deține spații construite, curți sau terenuri.",
    temei: "Regulamentul-cadru al serviciului de salubrizare (Ord. ANRSC 82/2015), art. 105 alin. (2), art. 106, art. 109.",
    termen: "La intervalele de mai sus și ori de câte ori e nevoie.",
    unde: "Cu un operator DDD licențiat ANRSC.",
    verificat: "verificat",
    sursa: "https://legeaz.net/monitorul-oficial-195-2015/ordinul-anrsc-82-2015/anexa-regulament-cadru",
    platforma: { cale: "/obligatii/ddd", text: "Dezinsecție și deratizare" },
  },
  periculoase: {
    titlu: "Deșeurile periculoase",
    ce: [
      "Caracterizarea deșeului periculos prin analize de laborator; buletinul se păstrează și se prezintă la cerere.",
      "Deșeurile periculoase nu se amestecă între ele și se ambalează și etichetează corespunzător.",
      "Peste 1 t/an din aceeași categorie: aprobarea transportului de la APM (Anexa 1), valabilă cel mult 2 ani.",
      "La fiecare transport: formularul de expediție (Anexa 2); sub 1 t/an ajunge formularul, în 3 exemplare.",
    ],
    cine: "Firmele care generează deșeuri cu cod marcat cu *.",
    temei: "OUG 92/2021, art. 8 alin. (4), art. 28, art. 29, art. 48 alin. (2); HG 1061/2008, art. 4–15, Anexele 1 și 2.",
    termen: "Caracterizarea: înainte de prima predare. Aprobarea: înainte de transport.",
    unde: "Aprobarea: APM din județul instalației de destinație; ruta: ISU.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/hg-1061-2008-transportul-deseurilor-periculoase-si-nepericuloase",
    platforma: { cale: "/obligatii/periculoase", text: "Deșeuri periculoase" },
  },
  uleiuri: {
    titlu: "Uleiurile uzate",
    ce: ["Uleiul uzat se predă în întregime numai operatorilor autorizați.", "Raport anual la APM."],
    cine: "Firmele care generează uleiuri uzate (coduri 13 xx xx).",
    temei: "OUG 92/2021, art. 31 alin. (3), art. 49 alin. (9).",
    termen: "30 aprilie, pentru anul anterior.",
    unde: "APM Constanța.",
    verificat: "verificat",
    sursa: "https://vranceacurata.ro/wp-content/uploads/2024/01/ordonanta-urgenta-92-2021-m-of-820-din-26-aug-2021.pdf",
    platforma: { cale: "/obligatii/uleiuri", text: "Uleiuri uzate" },
  },
  risipa: {
    titlu: "Risipa alimentară",
    ce: ["Planul anual de reducere a risipei alimentare și raportul anual, încărcate pe platforma națională.", "Planul se publică și pe site-ul firmei, dacă are site."],
    cine: "Operatorii din lanțul agroalimentar: restaurante, cantine, catering, magazine alimentare, producători.",
    temei: "Legea 217/2016, modificată prin Legea 49/2024.",
    termen: "31 martie, pentru anul anterior.",
    unde: "risipaalimentara.madr.ro (MADR); controlul: MADR și ANSVSA.",
    verificat: "neverificat",
    sursa: "https://startupcafe.ro/termen-2026-firmele-trebuie-sa-raporteze-cat-mai-repede-cum-au-redus-risipa-alimentara-altfel-risca-amenzi-de-pana-la-40-000-lei-ce-documente-trebuie-pregatite-si-raportate-96097",
    platforma: { cale: "/obligatii/risipa", text: "Risipa alimentară" },
  },
  autorizatie: {
    titlu: "Autorizația de mediu și viza anuală",
    ce: [
      "Activitățile din lista legală funcționează doar cu autorizație de mediu.",
      "Viza anuală: cererea, raportul anual de mediu, declarația pe propria răspundere și dovada tarifului (100 lei).",
    ],
    cine: "Firmele cu activități pentru care se emite autorizație de mediu.",
    temei: "OUG 195/2005; Ord. 1150/2020, art. 5 alin. (1) și (4), art. 8 alin. (1).",
    termen: "Viza: cererea cu 90–60 de zile înainte de ziua și luna emiterii autorizației.",
    unde: "APM Constanța (direcția județeană a ANMAP).",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/ordinul-1150-2020-procedura-vizei-anuale-a-autorizatiei-de-mediu",
    platforma: { cale: "/obligatii/autorizatie", text: "Autorizația de mediu" },
  },
  persoana: {
    titlu: "Persoana desemnată pentru gestiunea deșeurilor",
    ce: ["Titularul activității cu autorizație de mediu desemnează un angajat sau o terță persoană.", "Persoana e instruită printr-un curs recunoscut (OG 129/2000)."],
    cine: "Firmele cu autorizație de mediu.",
    temei: "OUG 92/2021, art. 23 alin. (4)–(5).",
    termen: "Permanent, cât durează activitatea autorizată.",
    unde: "Decizie internă de numire și certificatul de instruire.",
    verificat: "verificat",
    sursa: "https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor",
    platforma: { cale: "/obligatii/autorizatie", text: "Autorizația de mediu (persoana și certificatul)" },
  },
  afm: {
    titlu: "Fondul pentru mediu (AFM)",
    ce: [
      "Firma care doar generează deșeuri și le predă colectorilor nu depune declarație proprie la AFM.",
      "La vânzarea deșeurilor, 2% din venit se reține de colector și se declară de acesta.",
      "Firmele care pun pe piață produse ambalate declară lunar cantitățile de ambalaje și plătesc anual diferența față de ținte.",
    ],
    cine: "Firmele care vând deșeuri sau introduc pe piață produse ambalate.",
    temei: "OUG 196/2005, art. 9 alin. (1) lit. a) și d).",
    termen: "Ambalaje: declarația lunară, plata anuală până la 25 ianuarie.",
    unde: "AFM, online.",
    verificat: "verificat",
  },
};

export const NUME_VERIFICARE = { verificat: "verificat la sursă", neverificat: "neverificat la sursă" };
