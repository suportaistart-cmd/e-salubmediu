-- Încadrarea fiecărui punct de lucru în activitatea lui și într-o clasă de mărime (cerut de Cristi, 15.12.2026):
-- „un magazin mic față de unul mijlociu sau mare, dar nu comparăm un magazin mijlociu cu un restaurant”.
-- Activitățile, clasele și configurația de recipiente sunt din Anexa 5 ADI Dobrogea (Indici de generare a deșeurilor
-- pe tipuri de activitate, „propunere minimală A.D.I. Dobrogea pentru taxă”, Anexa 5 de gestiune 2026 ADI Dobrogea,
-- varianta cu unități militare, rândul 11.3; foaia reciclabile are numerotarea decalată la 7.x și 8.x, mapată după etichetă). Anexa e informativă: platforma nu impune minimul, doar arată volumul de referință al clasei și
-- semnalează automat când tomberoanele bifate sunt sub el.
--
-- Volumul de referință pe lună (m³) = volum recipient × nr. recipienți × frecvență (colectări/lună), pe rezidual
-- (inclusiv biodeșeuri) și pe reciclabile, ca în Anexa 5 (la reciclabile ADI ia un singur recipient în calcul).
-- Clasa se alege automat: prima clasă a activității ale cărei praguri (indicatorul activității, mp, angajați) cuprind
-- valorile punctului; altfel ultima clasă. Peste pragul ultimei clase („peste X”), volumul crește proporțional
-- cu indicatorul: × valoare / X. La plaje, volumul e pe 1.000 mp: × mp / 1.000.

create table clase_activitate (
  cod text primary key,                 -- numărul din Anexa 5
  grup text not null,                   -- activitatea
  activitate text not null,
  clasa text not null,                  -- mică / mijlocie / mare / unică
  ordine int not null,
  descriere text not null,              -- rândul din Anexa 5
  indicator text,                       -- indicatorul de mărime al activității (mese, camere, paturi etc.)
  valoare_pana_la numeric,
  mp_pana_la numeric,
  angajati_pana_la numeric,
  proportional_peste numeric,
  pe_mp numeric,
  rez_volum_mc numeric not null, rez_recipienti int not null, rez_frecventa numeric not null,
  rec_volum_mc numeric, rec_recipienti int, rec_frecventa numeric,
  sursa text not null default 'Anexa 5 de gestiune 2026 ADI Dobrogea (varianta cu unități militare)',
  unique (grup, ordine)
);
alter table clase_activitate enable row level security;
alter table clase_activitate force row level security;
create policy citire on clase_activitate for select to authenticated using (true);
create policy scriere_admin on clase_activitate for all to authenticated
  using (public.este_admin_platforma()) with check (public.este_admin_platforma());
grant select on clase_activitate to authenticated;

insert into clase_activitate (cod, grup, activitate, clasa, ordine, descriere, indicator, valoare_pana_la, mp_pana_la,
  angajati_pana_la, proportional_peste, pe_mp, rez_volum_mc, rez_recipienti, rez_frecventa, rec_volum_mc, rec_recipienti, rec_frecventa)
values
('1.1', 'restaurant', 'Restaurant', 'mică', 1, 'Sub 10 mese', 'mese', 9.99, null, null, null, null, 0.12, 1, 30.31, 0.12, 1, 2.15),
('1.2', 'restaurant', 'Restaurant', 'mijlocie', 2, 'Intre 10 si 30 mese', 'mese', 30, null, null, null, null, 0.24, 2, 30.31, 0.24, 1, 3.2),
('1.3', 'restaurant', 'Restaurant', 'mare', 3, 'Peste 30 mese', 'mese', null, null, null, 30, null, 0.24, 3, 30.31, 0.24, 1, 4.33),
('2.1', 'patiserie', 'Patiserii și cofetării', 'mică', 1, 'fara masa', 'mese', 0, null, null, null, null, 0.12, 1, 8.66, 0.12, 1, 2.15),
('2.2', 'patiserie', 'Patiserii și cofetării', 'mijlocie', 2, 'sub 5 mese', 'mese', 4.99, null, null, null, null, 0.12, 2, 8.66, 0.12, 1, 3.2),
('2.3', 'patiserie', 'Patiserii și cofetării', 'mare', 3, 'Peste 5 mese', 'mese', null, null, null, 5, null, 0.24, 2, 8.66, 0.12, 1, 4.33),
('3.1', 'bar', 'Baruri', 'mică', 1, 'Capacitate sub 50 persoane', 'persoane (capacitate)', 49.99, null, null, null, null, 0.12, 1, 8.66, 0.12, 1, 2.15),
('3.2', 'bar', 'Baruri', 'mijlocie', 2, 'Intre 50-100 persoane', 'persoane (capacitate)', 100, null, null, null, null, 0.24, 1, 8.66, 0.12, 1, 3.2),
('3.3', 'bar', 'Baruri', 'mare', 3, 'Peste 100 persoane', 'persoane (capacitate)', null, null, null, 100, null, 0.24, 2, 8.66, 0.12, 1, 4.33),
('4.1', 'hotel', 'Hoteluri și pensiuni', 'mică', 1, 'Sub 20 camere', 'camere', 19.99, null, null, null, null, 0.24, 4, 8.66, 0.24, 1, 2.15),
('4.2', 'hotel', 'Hoteluri și pensiuni', 'mijlocie', 2, 'Intre 20 - 40 camere', 'camere', 40, null, null, null, null, 0.24, 6, 8.66, 0.24, 1, 3.2),
('4.3', 'hotel', 'Hoteluri și pensiuni', 'mare', 3, 'Peste 40 camere', 'camere', null, null, null, 40, null, 1.1, 2, 8.66, 0.24, 1, 4.33),
('5.1', 'hotel_restaurant', 'Hoteluri și pensiuni cu restaurant', 'mică', 1, 'Sub 20 camere si restaurant', 'camere', 19.99, null, null, null, null, 0.24, 2, 30.31, 0.24, 1, 2.15),
('5.2', 'hotel_restaurant', 'Hoteluri și pensiuni cu restaurant', 'mijlocie', 2, 'Intre 20 - 40 camere si restaurant', 'camere', 40, null, null, null, null, 1.1, 1, 30.31, 0.24, 1, 3.2),
('5.3', 'hotel_restaurant', 'Hoteluri și pensiuni cu restaurant', 'mare', 3, 'Peste 40 camere si restaurant', 'camere', null, null, null, 40, null, 1.1, 2, 30.31, 0.24, 1, 4.33),
('6.1', 'camping', 'Camping pentru corturi și rulote', 'mică', 1, 'Sub 30 corturi si rulote', 'corturi și rulote', 29.99, null, null, null, null, 0.24, 1, 30.31, 0.24, 1, 2.15),
('6.2', 'camping', 'Camping pentru corturi și rulote', 'mijlocie', 2, 'Intre 30-60 corturi si rulote', 'corturi și rulote', 60, null, null, null, null, 0.24, 2, 30.31, 0.24, 1, 3.2),
('6.3', 'camping', 'Camping pentru corturi și rulote', 'mare', 3, 'Peste 60 corturi si rulote', 'corturi și rulote', null, null, null, 60, null, 1.1, 1, 30.31, 0.24, 1, 4.33),
('7.1', 'comert_amanunt', 'Vânzare cu amănuntul (inclusiv cash and carry)', 'mică', 1, 'Unitati de vanzare cu amanuntul (cash and carry)- unitati de vanzare cu suparafata mai mica de 100 mp si cu maxim 2 angajati', null, null, 99.99, 2, null, null, 0.24, 1, 4.33, 0.24, 1, 8.66),
('7.2', 'comert_amanunt', 'Vânzare cu amănuntul (inclusiv cash and carry)', 'mijlocie', 2, 'Unitati de vanzare cu amanuntul (cash and carry)- unitati de vanzare cu suparafata mai mica de 100 mp si cu maxim 15 angajati', null, null, 99.99, 15, null, null, 0.24, 2, 4.33, 0.24, 1, 8.66),
('7.3', 'comert_amanunt', 'Vânzare cu amănuntul (inclusiv cash and carry)', 'mare', 3, 'Unitati de vanzare cu amanuntul (cash and carry) - unitati de vanzare cu suprafata medie si mare', null, null, null, null, null, null, 1.1, 9, 8.66, 1.1, 1, 8.66),
('8.2', 'en_gros', 'Vânzare en-gros (obor, depozite, pepiniere, sere, materiale de construcții)', 'mică', 1, 'Unitati de vanzare en-gros cu suprafata mai mică de 100 mp- (obor, depozite de legume, carne, pepiniere, sere, materiale constructii etc)', null, null, 99.99, null, null, null, 0.12, 1, 30.31, 0.12, 1, 4.33),
('8.1', 'en_gros', 'Vânzare en-gros (obor, depozite, pepiniere, sere, materiale de construcții)', 'mare', 2, 'Unitati de vanzare en-gros cu suprafata mai mare de 100 mp- (obor, depozite de legume, carne, pepiniere, sere, materiale constructii etc)', null, null, null, null, null, null, 1.1, 2, 4.33, 0.24, 1, 4.33),
('9.1', 'piese_auto', 'Vânzare piese auto', 'unică', 1, 'Unitati de vanzare piese auto', null, null, null, null, null, null, 0.12, 1, 4.33, 0.12, 1, 2.15),
('9.2', 'piese_auto_dezmembrari', 'Vânzare piese auto din dezmembrări', 'unică', 1, 'Unitati de vanzare piese auto din dezmembrari', null, null, null, null, null, null, 1.1, 1, 4.33, 0.12, 1, 2.15),
('10', 'combustibili', 'Vânzare combustibili', 'unică', 1, 'Unitati de vanzare combustibili', null, null, null, null, null, null, 0.24, 4, 4.33, 1.1, 1, 8.66),
('11.1', 'birou', 'Alte activități decât comerțul (birouri, bănci, notari, avocați, contabili, consultanță, producție, cercetare, unități militare etc.)', 'mică', 1, 'Orice operator economic, care desfasoara alta activitate, mai putin comert intr-un birou de maxim 100 mp si maxim 5 angajati ( Banci, Notari, Avocati, Contabili, Consultanta, Intermediere ETC)', null, null, 100, 5, null, null, 0.12, 1, 4.33, 0.12, 1, 2.15),
('11.2', 'birou', 'Alte activități decât comerțul (birouri, bănci, notari, avocați, contabili, consultanță, producție, cercetare, unități militare etc.)', 'mijlocie', 2, 'Orice operator economic, care desfasoara alta activitate, mai putin comert intr-un birou de peste 100 mp si 5-20 angajati( Banci, Notari, Avocati, Contabili, Consultanta, Intermediere)', null, null, null, 20, null, null, 0.24, 2, 4.33, 0.12, 1, 4.33),
('11.3', 'birou', 'Alte activități decât comerțul (birouri, bănci, notari, avocați, contabili, consultanță, producție, cercetare, unități militare etc.)', 'mare', 3, 'Orice operator economic, care desfasoara alta activitate, mai putin comert intr-un birou de peste 100 mp sau 20-500 angajati( Inteprinderi de producție, Stațiuni de Cercetare, Unitați Militare, etc .)', null, null, null, null, null, null, 1.1, 4, 4.33, 1.1, 1, 4.33),
('12.1', 'invatamant', 'Unități de învățământ (fără grădinițe)', 'mică', 1, 'Unitati de invatamant (mai putin gradinite) cu un numar de elevi, studenti intre 1-50', 'elevi, studenți', 50, null, null, null, null, 0.24, 1, 8.66, 0.12, 1, 4.33),
('12.2', 'invatamant', 'Unități de învățământ (fără grădinițe)', 'mijlocie', 2, 'Unitati de invatamant (mai putin gradinite) cu un numar intre 51-250 de elevi, studenti', 'elevi, studenți', 250, null, null, null, null, 0.24, 3, 8.66, 0.24, 1, 4.33),
('12.3', 'invatamant', 'Unități de învățământ (fără grădinițe)', 'mare', 3, 'Unitati de invatamant (mai putin gradinite) cu un numar intre 251 -1000 elevi, studenti', 'elevi, studenți', 1000, null, null, null, null, 1.1, 2, 8.66, 1.1, 1, 3.2),
('12.4', 'invatamant', 'Unități de învățământ (fără grădinițe)', 'foarte mare', 4, 'Unitati de invatamant (mai putin gradinite) cu un numar de peste 1000 elevi, studenti', 'elevi, studenți', null, null, null, 1000, null, 1.1, 3, 8.66, 1.1, 1, 4.33),
('13.1', 'gradinita', 'Grădinițe, creșe', 'mică', 1, 'Gradinite, Creșe cu un număr de maxim 30 de copii', 'copii', 30, null, null, null, null, 0.24, 2, 8.66, 0.12, 1, 2.15),
('13.2', 'gradinita', 'Grădinițe, creșe', 'mijlocie', 2, 'Gradinite, Creșe cu un număr de 30- 100 copii', 'copii', 100, null, null, null, null, 0.24, 3, 8.66, 0.12, 1, 4.33),
('13.3', 'gradinita', 'Grădinițe, creșe', 'mare', 3, 'Gradinite, Creșe cu un număr de peste 100 copii', 'copii', null, null, null, 100, null, 0.24, 4, 8.66, 0.24, 1, 4.33),
('13.4', 'gradinita_prelungit', 'Grădinițe cu program prelungit', 'unică', 1, 'Gradinite cu program prelungit', null, null, null, null, null, null, 1.1, 2, 8.66, 0.24, 1, 8.66),
('14.1', 'service_auto', 'Reprezentanțe auto, service auto/bărci, vulcanizare, spălătorii auto', 'mică', 1, 'Reprezentanta auto, Service-uri auto/barci inclusiv vulcanizare, Spalatorii auto cu o suprafata de max 50mp', null, null, 50, null, null, null, 0.24, 1, 4.33, 0.12, 1, 2.15),
('14.2', 'service_auto', 'Reprezentanțe auto, service auto/bărci, vulcanizare, spălătorii auto', 'mare', 2, 'Reprezentanta auto, Service-uri auto/barci inclusiv vulcanizare, Spalatorii auto cu o suprafata de peste 50 mp', null, null, null, null, null, null, 1.1, 1, 4.33, 0.24, 1, 4.33),
('15.1', 'cabinet_medical', 'Cabinet medical individual', 'unică', 1, 'Cabinet Medical Individual', null, null, null, null, null, null, 0.12, 1, 4.33, 0.12, 1, 2.15),
('15.2', 'policlinica', 'Unități sanitare fără paturi cu 2–5 specialități, inclusiv dispensar', 'unică', 1, 'Unitati sanitare in care functioneaza intre 2-5 specialitati inclusiv dispensar', null, null, null, null, null, null, 0.24, 1, 4.33, 0.12, 1, 4.33),
('16.1', 'spital', 'Unități sanitare cu paturi', 'mică', 1, 'Unitati sanitare cu pana la 50 paturi', 'paturi', 50, null, null, null, null, 0.24, 4, 8.66, 0.24, 1, 2.15),
('16.2', 'spital', 'Unități sanitare cu paturi', 'mijlocie', 2, 'Unitati sanitare cu paturi intre 51-200', 'paturi', 200, null, null, null, null, 1.1, 3, 8.66, 1.1, 1, 2.15),
('16.3', 'spital', 'Unități sanitare cu paturi', 'mare', 3, 'Unitati sanitare cu peste 200 paturi', 'paturi', null, null, null, 200, null, 1.1, 6, 8.66, 1.1, 1, 4.33),
('16.4', 'baza_tratament', 'Unități sanitare cu bază de tratament, inclusiv azile de bătrâni', 'unică', 1, 'Unitati sanitare cu baza de tratament inclusiv azile de batrani', null, null, null, null, null, null, 1.1, 6, 30.31, 1.1, 1, 4.33),
('17.1', 'cult', 'Lăcașuri de cult', 'unică', 1, 'Lacasuri de cult (biserici, geamii, sinagoga etc)', null, null, null, null, null, null, 0.12, 1, 4.33, 0.12, 1, 2.15),
('17.2', 'manastire', 'Mănăstiri, schituri', 'unică', 1, 'Manastiri, Schit', null, null, null, null, null, null, 0.24, 2, 4.33, 0.12, 1, 2.15),
('17.3', 'manastire_cazare', 'Mănăstiri cu unitate de cazare', 'unică', 1, 'Manastiri cu unitate de cazare', null, null, null, null, null, null, 0.24, 4, 4.33, 0.24, 1, 4.33),
('18.1', 'institutie_publica', 'Instituții publice (primării, poliție, unități militare, ANAF etc.)', 'mică', 1, 'Institutii publice cu pana la 10 angajati (Primarie, Consiliu Local, ANAF, Institutii deconcentrate etc)', null, null, null, 10, null, null, 0.24, 1, 4.33, 0.12, 1, 2.15),
('18.2', 'institutie_publica', 'Instituții publice (primării, poliție, unități militare, ANAF etc.)', 'mijlocie', 2, 'Institutii publice cu 10-30 angajati (Primarie, Consiliu Local, ANAF, Institutii deconcentrate, etc)', null, null, null, 30, null, null, 1.1, 1, 4.33, 0.24, 1, 4.33),
('18.3', 'institutie_publica', 'Instituții publice (primării, poliție, unități militare, ANAF etc.)', 'mare', 3, 'Institutii publice cu peste 30 angajati ( ANAF, Institutii deconcentrate, etc)', null, null, null, null, null, null, 1.1, 2, 4.33, 1.1, 1, 4.33),
('19', 'productie', 'Întreprinderi de producție (50–200 mp, 5–20 salariați)', 'unică', 1, 'Intreprinderi de productie cu suprafata intre 50-200 mp si cu 5-20 de salariati', null, null, null, null, null, null, 1.1, 2, 4.33, 0.24, 1, 2.15),
('20', 'ferma', 'Ferme viticole, de animale, păsări', 'unică', 1, 'Ferme de viticole, animale, păsări', null, null, null, null, null, null, 0.24, 4, 4.33, 0.12, 1, 2.15),
('21', 'alte', 'Alte categorii necuprinse mai sus', 'unică', 1, 'Alte categorii de intreprinderi necuprinse in categoriile de mai sus', null, null, null, null, null, null, 0.12, 2, 4.33, 0.24, 1, 2.15),
('22.1', 'plaja_bar', 'Plajă cu bar', 'pe 1.000 mp', 1, 'Plaja cu bar la 1000mp', null, null, null, null, null, 1000, 0.24, 2, 30.31, null, null, null),
('22.2', 'plaja', 'Plajă fără bar', 'pe 1.000 mp', 1, 'Plaja fara bar la 1000mp', null, null, null, null, null, 1000, 0.12, 1, 30.31, null, null, null);

-- Ce declară firma la punctul de lucru: activitatea și mărimea ei.
alter table puncte_lucru
  add column activitate_adi text,
  add column valoare_activitate numeric check (valoare_activitate >= 0),
  add column suprafata_mp numeric check (suprafata_mp >= 0),
  add column nr_angajati int check (nr_angajati >= 0);

create or replace function public.trg_puncte_activitate()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.activitate_adi is not null and not exists (select 1 from public.clase_activitate c where c.grup = new.activitate_adi) then
    raise exception 'Activitate necunoscută.';
  end if;
  return new;
end $$;
create trigger activitate before insert or update of activitate_adi on puncte_lucru
  for each row execute function public.trg_puncte_activitate();

-- Clasa punctului și volumul de referință pe lună.
create or replace function public.referinta_punct(p_punct uuid)
returns table (cod text, activitate text, clasa text, descriere text, indicator text, factor numeric,
               rez_mc numeric, rec_mc numeric)
language sql stable security invoker set search_path = '' as $$
  with p as (select * from public.puncte_lucru where id = p_punct and activitate_adi is not null),
  c as (
    select c.*, p.valoare_activitate v, p.suprafata_mp mp from public.clase_activitate c, p
    where c.grup = p.activitate_adi
    order by (case when (c.valoare_pana_la is null or p.valoare_activitate <= c.valoare_pana_la)
                    and (c.mp_pana_la is null or p.suprafata_mp <= c.mp_pana_la)
                    and (c.angajati_pana_la is null or p.nr_angajati <= c.angajati_pana_la) then 0 else 1 end),
             c.ordine
    limit 1
  ), f as (
    select c.*, case when c.pe_mp is not null then coalesce(c.mp, 0) / c.pe_mp
                     when c.proportional_peste is not null and c.v > c.proportional_peste then c.v / c.proportional_peste
                     else 1 end k
    from c
  )
  select cod, activitate, clasa, descriere, indicator, round(k, 4),
         round(rez_volum_mc * rez_recipienti * rez_frecventa * k, 4),
         round(rec_volum_mc * rec_recipienti * rec_frecventa * k, 4)
  from f;
$$;
grant execute on function public.referinta_punct(uuid) to authenticated;
