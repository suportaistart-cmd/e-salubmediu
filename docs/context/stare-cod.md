# Starea codului și ce a rămas deschis (16.12.2026)

## Ce e în `main`
Repo privat `suportaistart-cmd/e-salubmediu`. Next.js (App Router) + Supabase (Postgres + RLS, Auth, Storage).
PR #1–#6 unite pe 16.12 (merge commits, în ordine). Pe `main`: `npm run test:db` 24/24 (inclusiv izolarea între firme) și `npm run build` trec [verificat de firul care a făcut unirea]. Neîncercat în browser pe un Supabase real.

| Migrații | Ce aduc |
|---|---|
| 0001–0005 | Schema multi-firmă, RLS, logica de calcul, date de referință, membri și fișiere |
| 0006–0010 | Date publice (zone, UAT), operatori ANRSC, IRIDEX, colectori fără validare, fără aprobări manuale |
| 0011 (PR #1) | Tarife pe categorii de tomberoane (Murfatlar 2027) |
| 0012 (PR #2) | 3 fracții, rectificative, registrul pe an cu 2 surse |
| 0013 (PR #3) | Registrul complet (art. 48, Anexa 1 HG 856), export APM |
| 0014–0015 (PR #4) | Module de obligații (DDD, periculoase, uleiuri, risipă, persoana desemnată, autorizație), modul medical, ghid |
| 0016 (PR #5) | Asistent AI opțional, cu cheia firmei criptată |
| 0017–0022 (PR #6) | Tarifele firmei, tomberoane lunare, 92 clase + CAEN, registru = max(tomberoane, documente), fără confirmare fiscală, decizia UAT ca bază |

Pagini principale (`src/app/f/[firma]/…`): puncte, tarife, tomberoane (+ declarație Murfatlar), declarație, predări (+ Anexa 3, formular expediție), contracte, evidență (+ Anexa 1), dosar, obligații (6 module + medicale), ghid, asistent, membri.

Variabile de mediu: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SALUBMEDIU_CHEIE_AI` (cheia de criptare pentru modulul AI; se pune în Vercel).

## Deschis – așteaptă decizia lui Cristi
1. **Pragul de avertizare** la scăderea cantității sub referință (propus pe card, fără răspuns).
2. **Renunțarea la email:** intrare cu email și parolă, mementouri doar în „Ce am de făcut”, documentele exportate și trimise de firmă. Câmpul de email al firmei e pus în așteptare până la răspuns.
3. **Documentele pentru AFM:** 2% deșeuri vândute sau ambalaje [neverificat dacă s-a decis].

## Deschis – pentru pornirea online
4. **Supabase** (cont nou, regiunea Frankfurt): Project URL + cheia anon. Cheia service_role nu se pune în chat.
5. **Vercel:** proiect legat de repo + variabilele de mai sus.
6. După pornire: test complet cu o firmă din Murfatlar.

## Neverificat / de completat
- Art. 52 alin. (6) L 101/2006 (taxa dublă).
- Câmpurile exacte ale raportării SIM/ANMAP (exportul APM are datele centralizate).
- Codul CAEN 8763 din lista firmelor Murfatlar.
- Destinatarul și termenul raportului anual pentru deșeuri medicale; normă veterinară specifică.
- Lista colectorilor autorizați nu e publică (APM); colectorii intră prin contractele firmelor.
- Municipiul Constanța: tarifele vin din HCL Constanța, nu din HAG ADI; neintroduse.
