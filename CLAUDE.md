# SalubMediu

Platformă SaaS (PWA) pentru firme: declarația de impunere către UAT, evidența
deșeurilor pe coduri (HG 856/2002) și justificative pentru AFM / Garda de Mediu.
Zona de start: județul Constanța. Designul aprobat e în documentul de design
(Claude Doc „SalubMediu — document de design MVP”).

Stack: Next.js (App Router) + Supabase (Postgres + RLS, Auth, Storage, regiune UE).
Migrațiile SQL sunt numerotate în `supabase/migrations/`. Fiecare tabel pe firmă
are `firma_id` și RLS; testul de izolare între firme (`npm run test:db`) trebuie
să treacă înainte de orice merge.

Reguli de lucru:
- Implementăm doar ce a stabilit Cristi. Nu adăugăm funcționalități necerute.
- Cristi scrie în română; răspunsurile și textele din aplicație sunt în română.

# Regulă de economie a resurselor (cerută explicit de utilizator)

Utilizatorul e sensibil la consum — sesiunile lungi de monitorizare pasivă
(abonări la evenimente PR, check-in-uri programate, verificări repetate ale
aceluiași status) au dus rapid aproape de limita platformei.

Reguli de urmat în acest proiect, în orice sesiune:

- **Nu te abona automat la evenimente GitHub** (PR-uri, CI, Vercel) decât
  dacă utilizatorul cere explicit monitorizare live. Verifică o singură
  dată, la cerere, nu în buclă pe fiecare schimbare de status.
- **Nu programa check-in-uri/wakeup-uri automate** "de siguranță" dacă
  utilizatorul oricum confirmă manual pașii (merge, testare). Un check-in
  programat costă resurse chiar dacă nu găsește nimic nou.
- **După ce termini o sarcină**, întreabă dacă mai e nevoie de ceva și, dacă
  nu vine un răspuns cu o sarcină nouă, oprește-te — nu porni niciun proces
  de fundal, nicio verificare periodică.
- **Răspunsuri implicit concise** — detaliu complet doar când utilizatorul
  cere explicit asta.

Această regulă a fost cerută pentru toate proiectele utilizatorului — repet-o
în orice alt repo nou.

# Context salvat
Deciziile lui Cristi (cu data), sursele legale și starea codului sunt în
`docs/context/` (copie în fișierele proiectului, `salubmediu/context/`).
Citește-le înainte de orice modificare a regulilor de calcul.
