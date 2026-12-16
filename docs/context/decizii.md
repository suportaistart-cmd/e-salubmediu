# Deciziile lui Cristi (26.11 – 16.12.2026)

## 1. Rolul platformei
- 26.11 – Serviciu independent **pentru firme** (noncasnici), nu platforma unei primării. Zona de start: ADI Dobrogea, județul Constanța; Murfatlar întâi.
- 26.11 – Preia munca de mediu a firmei și pregătirea pentru control; datele vin din contractul cu UAT și de la alți colectori autorizați.
- 03.12 – Trei obiective: (1) declarația de impunere către UAT; (2) evidența deșeurilor pe coduri predate; (3) justificative pentru AFM, Garda de Mediu și alte instituții.
- 03.12 – Multi-firmă: o bază Postgres comună, separare prin RLS pe `firma_id`, roluri prin apartenență (inclusiv consultant pe mai multe firme).
- 03.12 – Aplicație web (PWA), cu abonament, din browser. Totul se exportă, se printează și se salvează local (PDF, Excel/CSV, ZIP).
- 03.12 – Ușor de folosit, ghidat pas cu pas. Asistentul AI era lăsat pentru etapa 2 (vezi 12.12, modul opțional).
- 03.12 – „Nu ne interesează decât ce am stabilit.” Fără reguli de depozitare. Fără funcții cerute de nimeni.
- 03.12 – Platforma nu aplică regulile din HCL (ex. taxa ×3); dă doar datele pentru calcul.
- 03.12 – Platformă simplă, cu date concrete verificate automat. Fără validări sau aprobări manuale (consultant, administrator).
- 03.12 – De la concurenți se iau doar idei și date publice, nu cod: preluare date ANAF după CUI, listă de colectori, Anexa 3 la predare, mementouri.
- 03.12 – Design aprobat („Da”); MVP construit. Nume produs: **E_salubmed**; repo `e-salubmediu`.
- 12.12 – Firma trebuie să aibă în platformă toate instrumentele cerute de lege sau de UAT.
- 16.12 – Aplicația **nu confirmă plăți** și nu confirmă nimic în locul UAT-ului. Ține evidența și ajută firma la declarații și anexe.
- 16.12 – Platforma verifică după regulile ei („verificat de platformă”). Cantitățile le certifică doar UAT-ul (decizia de impunere) și operatorii (documentele de predare).
- 16.12 – Documentele se exportă (PDF/Excel), iar firma le trimite singură.

## 2. Declarația de impunere și decizia UAT
- 03.12 – Firma își ține evidența și depune declarația; ce plătește se confirmă prin decizia de impunere a UAT.
- 03.12 – Cantitățile declarate se consideră predate operatorului UAT, dacă firma nu le modifică.
- 12.12 – Pe fiecare an: o declarație anuală + oricâte rectificative (pe plus sau pe minus), depuse la taxe și impozite. Declarația are 3 fracții, calculate după specificul activității.
- 12.12 – ÎNLOCUIT 16.12: „confirmare = scan înregistrat + dovada plății”. Acum declarația intră în registru când firma o marchează depusă; scanul și plata sunt doar arhivă.
- 15.12 – Modelul declarației = formularul Murfatlar „Declarație impunere taxa salubrizare utilizatori noncasnici” (HCL 98/19.08.2026).
- 16.12 – Declarația = tomberoanele declarate (recipient × frecvență pe lună).
- 16.12 – Când cantitatea scade sub declarație, firma face rectificativă; altfel plătește suma inițială.
- 16.12 – Declarația firmei e provizorie. Decizia UAT (poate diferi) e baza cantităților și a sumei de plată. După decizie, declarația inițială rămâne doar în arhivă, fără comparație.
- 16.12 – Decizia = declarația: firma pune doar numărul și data. Decizia diferă: firma trece obligatoriu suma și cantitățile pe toate 3 fracțiile (0 la fracția neimpusă).
- 16.12 – Valorile din decizie nu se recalculează. Platforma doar le împarte pe luni și transformă mc în kg pentru registru.

## 3. Tarife și densități
- 09.12 – Tarifele Murfatlar 2027 intră în declarație pe categorii de tomberoane; preț tomberon = volum × tarif; densitatea face trecerea mc ↔ kg.
- 09.12 – Murfatlar și Siminoc: colectare separată pe 3 fracții (rezidual, reciclabil, biodegradabil). Bio se plătește cu tariful rezidualelor.
- 09.12 – Se aplică densitățile SMID date de ADI Dobrogea, conform Ord. ANRSC 640/2022. NU 60 kg/mc la reciclabile.
- 09.12 – Valorile 2026 doar pentru comparație. Contează numai cele aprobate pentru 2027.
- 15.12 – Tarifele nu se mai iau automat de la ADI/HCL. Firma le introduce pe fiecare tip de deșeu, cu documentul ca dovadă; platforma doar calculează. Lista de tipuri e deschisă (tipuri pe care nu le preia salubrizarea).
- 15.12 – Reciclabile: un singur preț și o singură densitate (media ADI, 150 kg/mc), pentru că firmele nu cântăresc, iar operatorul facturează pe tomberon. Platforma nu calculează medii.
- 15.12 – Sursa: HAG 34 ADI Dobrogea. Separarea incorectă se taxează dublu (621,04 / 538,00 lei/mc); firma bifează când i s-a constatat.
- 15.12 – Anexa 5 ADI e doar pentru informare; nu e minim în platformă.
- 15.12 – **Toate calculele pe valorile 2027:** taxa 310,52 lei/mc reciclabile și 269,00 lei/mc reziduale inclusiv bio (cu 5% administrare inclus); densități 150 / 350 / 350 kg/mc (reciclabile / reziduale / bio).
- 15.12 – Frecvențe (calculatorul Murfatlar): 1; 2,15; 4,33; 8,66; 30,31 ridicări pe lună. Lei = preț pe golire × containere × ridicări.

## 4. Tomberoane și clase de activitate
- 15.12 – Lunar, firma bifează tomberoanele (tip deșeu, container, număr, frecvență); platforma calculează lei și le compară cu specificul firmei.
- 15.12 – Fiecare firmă e încadrată în activitatea ei și într-o clasă de mărime. Comparația se face doar în aceeași activitate. Ales: trepte Anexa 5 + proporțional peste ultimul prag.
- 15.12 – Tabelul de clase pentru Murfatlar: fără plaje și camping; unități militare clasă separată după efectiv; clase noi aprobate (saloane, construcții, farmacii, dispensar, fitness, clinici, hale, crame, ferme, service auto, portuare, transport). Abatoare: nu.
- 15.12 – Fiecare clasă are toate codurile CAEN (Rev.2 și Rev.3); încadrare automată după CAEN. Codul 8763 din lista Murfatlar e de verificat.
- 15.12 – Principiu: deșeul municipal îl produc oamenii, nu activitatea; deșeul de producție e pe contract separat. Clasa se alege după persoane. Excepție: restaurante, catering, hoteluri, piețe (după activitate). Rezultat: 92 de clase.
- 15.12 – Cele 3 propuneri după comparația cu normele UE (producție mică, depozitare mică, treaptă comerț 16–50) **nu** au fost aprobate.
- 16.12 – Referința rămâne adaptată la România. Administratorul firmei își poate pune valorile proprii. Creșterea e liberă; scăderea prea mare dă avertizare, fără blocare.
- 16.12 – ÎNLOCUIT: regula din 03.12 „norma = minim needitabil”.

## 5. Registru și predări
- 03.12 – Contract separat cu alt operator: se trece doar ce se predă, în luna predării, cu documentul. Fără estimări. Predările la interval propriu nu dau avertizări.
- 12.12 – Registrul pe an arată două surse și totalul: salubrizarea UAT (prin declarație) și contractele separate (operator, contract, cod), fiecare cu dovezile.
- 12.12 – Temeiul registrului: art. 48 OUG 92/2021 (lunar pe coduri, raport APM până la 15 martie, păstrare 3 ani). Registru completat + export APM.
- 12.12 – Predări obișnuite: butonul „Completează” precompletează predarea de luna trecută.
- 12.12 – Citirea automată (AI/OCR) respinsă: firma completează de mână și încarcă documentul.
- 12.12 – Poze: max. 1600 px, sub 1 MB, în toată platforma.
- 12.12 – Modul opțional „Asistent AI” cu cheia proprie a firmei (Anthropic/Google/OpenAI) și ghid de conectare. „Treaba lui, e AI-ul lui.”
- 16.12 – Registrul și anexele iau tomberoanele declarate (mc × densitate). Dacă documentele de predare arată mai mult, se ia cantitatea din documente.
- 16.12 – Predarea mai mare se completează manual: operator, dată, nr. document, cantitate.

## 6. Obligații, colectori și AFM
- 03.12 – Colectori: listă ANRSC (11 operatori, inclusiv IRIDEX). Firma încarcă autorizația; platforma verifică singură termenul și codurile, fără validare de către Cristi.
- 12.12 – Cele 6 obligații lipsă devin module pe care firma le activează singură: DDD (activ din start), deșeuri periculoase, uleiuri uzate, risipa alimentară, persoana desemnată, autorizația de mediu. Plus modul medical/veterinar.
- 12.12 – DDD: orice firmă licențiată ANRSC; platforma verifică doar licența și termenul.
- 12.12 – Ghid: o singură pagină de text; cuvintele-cheie duc la fișe.
- 12.12 – Modulele rămân chiar dacă le folosesc puține firme, mai ales cele medicale și veterinare.
- 12.12 – AFM: firma care doar generează deșeuri nu are declarație proprie la AFM. Alegerea documentelor AFM (2% deșeuri vândute sau ambalaje) a rămas fără răspuns [neverificat dacă s-a decis].
- 12.12 – ADI Dobrogea are contracte pe zone; Municipiul Constanța are contract separat, dar face parte din Zona 1.

## 7. Pornire online
- 15.12 – Contul Supabase gratuit are limita de proiecte atinsă. LUMEN rămâne pornit. Recomandat: cont nou doar pentru SalubMediu (regiunea Frankfurt) [neverificat dacă e creat].
- 16.12 – PR #1–#6 unite în `main` la cererea lui Cristi.
- 16.12 – Firma își introduce adresa ei de email. Propunerea de a renunța complet la trimiterea de emailuri e fără răspuns.

## Reguli de lucru (permanente)
- Răspunsuri în română, scurte; surse marcate [verificat]/[neverificat]/[estimare].
- Formula sau tabelul se propune și se aprobă înainte de cod, când se schimbă reguli de calcul.
- Fără prezentări lungi; fără abonări automate la PR/CI; fără verificări programate, dacă nu se cer.
