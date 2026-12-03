-- SalubMediu: funcții de acces și politici RLS.
-- Toate funcțiile security definer au search_path fixat (lecția din CIUBIX).

create or replace function public.este_admin_platforma()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select u.este_admin_platforma from public.utilizatori u where u.id = auth.uid()), false);
$$;

-- Rolul utilizatorului curent în firmă (null dacă nu e membru).
create or replace function public.rol_in_firma(p_firma uuid)
returns public.rol_firma language sql stable security definer set search_path = '' as $$
  select a.rol from public.apartenente a
  where a.firma_id = p_firma and a.utilizator_id = auth.uid() and a.revocat_la is null
  limit 1;
$$;

-- Acces de suport acordat de firmă administratorului platformei (7 zile).
create or replace function public.are_acces_suport(p_firma uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.este_admin_platforma() and exists (
    select 1 from public.acces_suport s where s.firma_id = p_firma and s.expira_la > now());
$$;

create or replace function public.este_membru(p_firma uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.rol_in_firma(p_firma) is not null or public.are_acces_suport(p_firma);
$$;

create or replace function public.are_rol(p_firma uuid, p_roluri public.rol_firma[])
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.rol_in_firma(p_firma) = any (p_roluri), false);
$$;

-- Acces la un punct de lucru: membrii fără restricție sau operatorii cu punctul în listă.
create or replace function public.poate_punct(p_firma uuid, p_punct uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.are_acces_suport(p_firma) or exists (
    select 1 from public.apartenente a
    where a.firma_id = p_firma and a.utilizator_id = auth.uid() and a.revocat_la is null
      and (a.puncte_lucru_permise is null or p_punct = any (a.puncte_lucru_permise)));
$$;

-- Administrator firmă sau consultant (operatorii nu gestionează firma).
create or replace function public.gestioneaza(p_firma uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.are_rol(p_firma, array['admin_firma', 'consultant']::public.rol_firma[])
      or public.are_acces_suport(p_firma);
$$;

-- Abonament activ: scrierile sunt permise doar în proba sau activ; expirat = doar citire.
create or replace function public.poate_scrie(p_firma uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.firme f where f.id = p_firma
                 and f.stare_abonament in ('proba', 'activ') and f.abonament_pana_la >= current_date);
$$;

-- ---------------------------------------------------------------------------
-- Activare RLS pe toate tabelele
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'utilizatori','cabinete','membri_cabinet','firme','apartenente','invitatii','acces_suport','jurnal_acces',
    'coduri_deseuri','uat','sabloane_uat','profiluri_activitate','indicatori','norme','densitati','colectori',
    'autorizatii_colectori','temeiuri_legale','tipuri_obligatii',
    'persoane_firma','puncte_lucru','documente','valori_indicatori','colectori_propusi','contracte','estimari',
    'declaratii','decizii_impunere','plati','predari','luni_inchise','obligatii','dosare','jurnal_modificari']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Date de referință: citire pentru orice utilizator autentificat, scriere doar admin platformă.
do $$
declare t text;
begin
  foreach t in array array['coduri_deseuri','uat','sabloane_uat','profiluri_activitate','indicatori','norme',
                           'densitati','colectori','autorizatii_colectori','temeiuri_legale','tipuri_obligatii']
  loop
    execute format('create policy citire on public.%I for select to authenticated using (true)', t);
    execute format('create policy scriere_admin on public.%I for all to authenticated
                    using (public.este_admin_platforma()) with check (public.este_admin_platforma())', t);
  end loop;
end $$;

-- utilizatori: fiecare își vede și își editează rândul (nu poate deveni admin platformă).
create policy propriu_citire on utilizatori for select to authenticated
  using (id = auth.uid() or public.este_admin_platforma());
create policy propriu_editare on utilizatori for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and este_admin_platforma = (select u.este_admin_platforma from utilizatori u where u.id = auth.uid()));

-- cabinete
create policy citire on cabinete for select to authenticated using (
  public.este_admin_platforma() or exists (select 1 from membri_cabinet m where m.cabinet_id = cabinete.id and m.utilizator_id = auth.uid()));
create policy citire on membri_cabinet for select to authenticated using (utilizator_id = auth.uid() or public.este_admin_platforma());

-- firme: membrii citesc; gestionarii editează datele firmei (nu abonamentul — vezi trigger).
create policy citire on firme for select to authenticated using (public.este_membru(id) or public.este_admin_platforma());
create policy editare on firme for update to authenticated using (public.gestioneaza(id)) with check (public.gestioneaza(id));
create policy admin on firme for all to authenticated using (public.este_admin_platforma()) with check (public.este_admin_platforma());

-- apartenente: membrii văd colegii; doar admin_firma modifică, prin funcții (nu direct).
create policy citire on apartenente for select to authenticated using (public.este_membru(firma_id) or public.este_admin_platforma());

create policy citire on invitatii for select to authenticated using (public.gestioneaza(firma_id));
create policy creare on invitatii for insert to authenticated with check (public.are_rol(firma_id, array['admin_firma']::rol_firma[]));
create policy stergere on invitatii for delete to authenticated using (public.are_rol(firma_id, array['admin_firma']::rol_firma[]));

create policy citire on acces_suport for select to authenticated using (public.gestioneaza(firma_id) or public.este_admin_platforma());
create policy acordare on acces_suport for insert to authenticated
  with check (public.are_rol(firma_id, array['admin_firma']::rol_firma[]) and acordat_de = auth.uid());
create policy revocare on acces_suport for delete to authenticated using (public.are_rol(firma_id, array['admin_firma']::rol_firma[]));

create policy citire on jurnal_acces for select to authenticated using (public.gestioneaza(firma_id) or public.este_admin_platforma());

-- Tabele pe firmă, gestionate de admin_firma/consultant (citire pentru toți membrii).
do $$
declare t text;
begin
  foreach t in array array['puncte_lucru','contracte','colectori_propusi','decizii_impunere','plati','obligatii','dosare']
  loop
    execute format('create policy citire on public.%I for select to authenticated using (public.este_membru(firma_id))', t);
    execute format('create policy scriere on public.%I for all to authenticated
                    using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
                    with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))', t);
  end loop;
end $$;

-- Operatorii văd doar punctele lor de lucru.
drop policy citire on puncte_lucru;
create policy citire on puncte_lucru for select to authenticated using (public.poate_punct(firma_id, id));

-- Date sensibile: persoane (CNP), declarații, estimări — fără operatori.
create policy citire on persoane_firma for select to authenticated using (public.gestioneaza(firma_id));
create policy scriere on persoane_firma for all to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));

create policy citire on declaratii for select to authenticated using (public.gestioneaza(firma_id));
create policy scriere on declaratii for update to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));
-- Inserarea declarațiilor se face doar prin genereaza_declaratie().

create policy citire on estimari for select to authenticated using (public.gestioneaza(firma_id));
-- Estimările se scriu doar prin calculeaza_estimare() / aproba_estimare().

-- Valori indicatori: gestionarii (operatorii nu modifică baza de calcul).
create policy citire on valori_indicatori for select to authenticated using (public.gestioneaza(firma_id));
create policy scriere on valori_indicatori for all to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));

-- Documente: membrii (operatorii doar ce au încărcat ei sau sunt legate de punctele lor — simplificat: ce au încărcat).
create policy citire on documente for select to authenticated using (
  public.gestioneaza(firma_id) or (public.este_membru(firma_id) and incarcat_de = auth.uid()));
create policy incarcare on documente for insert to authenticated
  with check (public.este_membru(firma_id) and public.poate_scrie(firma_id) and incarcat_de = auth.uid());

-- Predări: membrii cu acces la punct.
create policy citire on predari for select to authenticated using (public.poate_punct(firma_id, punct_lucru_id));
create policy inserare on predari for insert to authenticated
  with check (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id) and sursa = 'document');
create policy editare on predari for update to authenticated
  using (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id))
  with check (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id));
create policy stergere on predari for delete to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));

create policy citire on luni_inchise for select to authenticated using (public.poate_punct(firma_id, punct_lucru_id));
create policy inchidere on luni_inchise for insert to authenticated
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));

create policy citire on jurnal_modificari for select to authenticated using (public.gestioneaza(firma_id));
-- jurnal_modificari se scrie doar din triggere; nu are politici de scriere.

-- Drepturi de tabel (RLS face restul).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on jurnal_modificari, jurnal_acces, estimari from authenticated;
revoke insert on declaratii, apartenente from authenticated;
revoke update, delete on apartenente from authenticated;
