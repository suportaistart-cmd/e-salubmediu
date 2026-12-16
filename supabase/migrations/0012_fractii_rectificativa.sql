-- Declarația de impunere pe 3 fracții (reziduale, reciclabile, biodegradabile), calculate din specificul
-- activității fiecărui punct de lucru, și Declarația de impunere rectificativă (pe plus sau pe minus).
--
-- Calcul pe fracție: indicatori × normă × zile = kg după normă (specificul activității: profil + indicatori),
-- împărțit pe fracții după compoziția deșeurilor; fiecare fracție nu scade sub partea ei din normă;
-- predările documentate pot doar crește o fracție (reciclabile/bio), iar ce crește trece din reziduale.
-- Totalul nu scade sub normă. kg → m³ cu densitatea fracției → × tariful fracției.
-- Platforma nu aplică reguli HCL (ex. tarif triplu); doar furnizează datele.

-- ---------------------------------------------------------------------------
-- Compoziția pe fracții (procente din cantitatea după normă)
-- Cea mai specifică regulă câștigă: UAT + profil > UAT > profil > implicit; mediul (urban/rural) după tipul UAT.
-- ---------------------------------------------------------------------------
create table compozitie_fractii (
  id uuid primary key default gen_random_uuid(),
  sablon_uat_id uuid references sabloane_uat (id) on delete cascade,   -- null = toate UAT-urile
  profil_id uuid references profiluri_activitate (id) on delete cascade, -- null = toate activitățile
  mediu text check (mediu in ('urban', 'rural')),                        -- null = ambele
  categorie categorie_tomberon not null,
  procent numeric(5, 2) not null check (procent >= 0 and procent <= 100),
  sursa text not null,
  unique nulls not distinct (sablon_uat_id, profil_id, mediu, categorie)
);
alter table compozitie_fractii enable row level security;
alter table compozitie_fractii force row level security;
create policy citire on compozitie_fractii for select to authenticated using (true);
create policy scriere_admin on compozitie_fractii for all to authenticated
  using (public.este_admin_platforma()) with check (public.este_admin_platforma());

-- Implicit: compoziția deșeurilor menajere și similare din proiectul PJGD Constanța (iulie 2020), preluată în
-- caietul de sarcini ADI Dobrogea pentru colectare, Lotul 2 (Anexa 2). Grupare:
-- reciclabile = hârtie-carton + plastic + metal + sticlă + lemn (30,77 % urban / 25,81 % rural);
-- biodegradabile = biodeșeuri, inclusiv deșeuri verzi (59,25 % / 63,39 %);
-- reziduale = restul: textile, voluminoase, periculoase, altele (9,98 % / 10,80 %).
-- Când HCL-ul unui UAT dă compoziția pe activitate, se adaugă rânduri cu sablon_uat_id și profil_id.
insert into compozitie_fractii (mediu, categorie, procent, sursa)
select v.mediu, v.categorie::categorie_tomberon, v.procent,
       'Proiect PJGD Constanța (iulie 2020), compoziția deșeurilor menajere și similare; caiet de sarcini ADI Dobrogea colectare Lotul 2, Anexa 2'
from (values ('urban', 'reciclabile', 30.77), ('urban', 'biodegradabile', 59.25), ('urban', 'reziduale', 9.98),
             ('rural', 'reciclabile', 25.81), ('rural', 'biodegradabile', 63.39), ('rural', 'reziduale', 10.80)) v (mediu, categorie, procent);

-- ---------------------------------------------------------------------------
-- Declarația rectificativă: legătura cu declarația depusă pe care o rectifică și diferențele
-- ---------------------------------------------------------------------------
alter table declaratii
  add column rectifica_id uuid references declaratii (id),
  add column diferente jsonb,
  add column canal_depunere text;

alter table declaratii add column confirmata_la timestamptz;

alter table plati alter column decizie_id drop not null,
  add column declaratie_id uuid references declaratii (id) on delete cascade,
  add constraint plati_tinta check (decizie_id is not null or declaratie_id is not null);

-- Ponderea pe fracții a punctului de lucru, din declarațiile confirmate (doar scriere automată).
create table ponderi_fractii (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  an int not null,
  declaratie_id uuid not null unique references declaratii (id) on delete cascade,
  reziduale numeric(5, 2) not null,
  reciclabile numeric(5, 2) not null,
  biodegradabile numeric(5, 2) not null,
  calculat_la timestamptz not null default now()
);
create index on ponderi_fractii (punct_lucru_id, an);
alter table ponderi_fractii enable row level security;
alter table ponderi_fractii force row level security;
create policy citire on ponderi_fractii for select to authenticated using (public.gestioneaza(firma_id));
grant select on ponderi_fractii, compozitie_fractii to authenticated;
revoke insert, update, delete on ponderi_fractii from authenticated;

-- Declarația nu se mai modifică direct: se generează și se marchează depusă doar prin funcții.
drop policy scriere on declaratii;
revoke update, delete on declaratii from authenticated;

-- ---------------------------------------------------------------------------
-- Calculul
-- ---------------------------------------------------------------------------
create or replace function public.calculeaza_estimare(p_punct uuid, p_an int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_p public.puncte_lucru; v_s public.sabloane_uat; v_id uuid; v_uat public.uat;
  v_detaliu jsonb := '[]'; v_norma_kg numeric := 0; v_r record; v_norma public.norme; v_sursa text := 'HCL';
  v_predat numeric; v_reciclat numeric; v_total numeric; v_rezidual numeric; v_taxabil_kg numeric;
  v_densitate numeric; v_cantitate numeric; v_suma numeric; v_are_contract boolean; v_mult numeric;
  v_fara_dovada text[] := '{}'; v_stare public.stare_estimare := 'valida'; v_exclusi text[];
  v_t record; v_categorii jsonb := '[]'; v_dens_cat numeric; v_mc_cat numeric; v_vol_l int; v_mc_total numeric := 0;
  v_mediu text; v_cheie public.compozitie_fractii; v_pct jsonb := '{}'; v_suma_pct numeric;
  v_doc_rec numeric := 0; v_doc_bio numeric := 0; v_doc_rez numeric := 0;
  v_kg_rec numeric; v_kg_bio numeric; v_kg_rez numeric; v_kg_cat numeric; v_doc_cat numeric;
  v_pond public.ponderi_fractii; v_sursa_pond text;
  v_dep public.declaratii; v_dep_det jsonb; v_prev jsonb; v_x jsonb; v_modificari jsonb := '[]';
begin
  select * into v_p from public.puncte_lucru where id = p_punct;
  if not found or not public.gestioneaza(v_p.firma_id) then raise exception 'Fără acces la punctul de lucru.'; end if;
  if v_p.profil_id is null then raise exception 'Alege profilul de activitate al punctului de lucru.'; end if;
  v_s := public.sablon_valabil(v_p.uat_id, p_an);
  if v_s.id is null then raise exception 'Nu există încă regulile UAT-ului pentru anul %.', p_an; end if;
  select * into v_uat from public.uat where id = v_p.uat_id;

  -- Ultima declarație depusă pentru punct și an: față de ea se face rectificativa.
  select * into v_dep from public.declaratii d where d.punct_lucru_id = p_punct and d.an = p_an and d.stare = 'depusa'
    order by d.versiune desc limit 1;
  if v_dep.id is not null then select e.detaliu into v_dep_det from public.estimari e where e.id = v_dep.estimare_id; end if;

  for v_r in select vi.*, i.denumire, i.unitate from public.valori_indicatori vi
             join public.indicatori i on i.id = vi.indicator_id
             where vi.punct_lucru_id = p_punct and vi.an = p_an loop
    select * into v_norma from public.norme n
      where n.sablon_uat_id = v_s.id and n.profil_id = v_p.profil_id and n.indicator_id = v_r.indicator_id
      order by n.valabil_de_la desc limit 1;
    if v_norma.id is null then
      select * into v_norma from public.norme n
        where n.sablon_uat_id is null and n.profil_id = v_p.profil_id and n.indicator_id = v_r.indicator_id
        order by n.valabil_de_la desc limit 1;
      v_sursa := 'SR 13400:2016';
    end if;
    if v_norma.id is null then raise exception 'Lipsește norma pentru indicatorul „%”.', v_r.denumire; end if;
    v_detaliu := v_detaliu || jsonb_build_object(
      'indicator_id', v_r.indicator_id, 'indicator', v_r.denumire, 'unitate', v_r.unitate, 'valoare', v_r.valoare,
      'kg_pe_zi', v_norma.kg_pe_zi, 'zile', v_p.zile_functionare_an,
      'kg_an', round(v_r.valoare * v_norma.kg_pe_zi * v_p.zile_functionare_an, 2),
      'sursa_norma', v_norma.sursa, 'document_id', v_r.document_id);
    v_norma_kg := v_norma_kg + v_r.valoare * v_norma.kg_pe_zi * v_p.zile_functionare_an;
  end loop;
  if v_norma_kg = 0 then raise exception 'Introdu indicatorii punctului de lucru pentru anul %.', p_an; end if;

  -- Codurile cu contract separat nu intră în declarație.
  select coalesce(array_agg(distinct c), '{}') into v_exclusi
  from public.contracte ct, unnest(ct.coduri_deseuri) c
  where ct.firma_id = v_p.firma_id and ct.tip = 'colector_separat'
    and (ct.punct_lucru_id is null or ct.punct_lucru_id = p_punct)
    and ct.data <= make_date(p_an, 12, 31) and (ct.valabil_pana_la is null or ct.valabil_pana_la >= make_date(p_an, 1, 1));

  select coalesce(sum(cantitate_kg) filter (where not (cod_deseu = any (v_exclusi))), 0),
         coalesce(sum(cantitate_kg) filter (where destinatie = 'reciclare'), 0)
    into v_predat, v_reciclat
  from public.predari where punct_lucru_id = p_punct and sursa = 'document' and extract(year from data) = p_an;

  -- Totalul nu scade niciodată sub normă; dacă s-a predat documentat mai mult, se declară cât s-a predat.
  v_total := greatest(v_norma_kg, v_predat);
  v_rezidual := greatest(v_total - v_reciclat, 0);
  v_taxabil_kg := case when v_s.baza_taxare = 'rezidual' then v_rezidual else v_total end;

  v_densitate := coalesce(v_s.densitate_kg_m3, public.densitate_cod('20 03 01'), 320);
  v_cantitate := case when v_s.unitate_tarif = 'tona' then v_taxabil_kg / 1000 else v_taxabil_kg / v_densitate end;

  select exists (select 1 from public.contracte ct where ct.firma_id = v_p.firma_id and ct.tip = 'operator_uat'
                 and (ct.punct_lucru_id is null or ct.punct_lucru_id = p_punct)
                 and ct.data <= make_date(p_an, 12, 31) and (ct.valabil_pana_la is null or ct.valabil_pana_la >= make_date(p_an, 1, 1)))
    into v_are_contract;
  v_mult := case when v_are_contract then 1 else v_s.multiplicator_fara_contract end;
  v_suma := case when v_are_contract and not v_s.se_aplica_firmelor_cu_contract then 0
                 else round(v_cantitate * v_s.tarif * v_mult, 2) end;

  -- Trei fracții, fiecare cu tariful (lei/m³) și densitatea ei.
  if exists (select 1 from public.tarife_categorii tc where tc.sablon_uat_id = v_s.id) then
    v_mediu := case when v_uat.tip = 'comuna' then 'rural' else 'urban' end;
    -- Ponderea proprie a punctului (din ultima declarație confirmată pe un an anterior) are prioritate.
    select * into v_pond from public.ponderi_fractii pf where pf.punct_lucru_id = p_punct and pf.an < p_an
      order by pf.an desc, pf.calculat_la desc limit 1;
    if v_pond.id is not null then
      v_sursa_pond := 'Ponderea punctului din declarația confirmată pe ' || v_pond.an;
      v_pct := jsonb_build_object(
        'reziduale', jsonb_build_object('procent', v_pond.reziduale, 'sursa', v_sursa_pond),
        'reciclabile', jsonb_build_object('procent', v_pond.reciclabile, 'sursa', v_sursa_pond),
        'biodegradabile', jsonb_build_object('procent', v_pond.biodegradabile, 'sursa', v_sursa_pond));
      v_suma_pct := v_pond.reziduale + v_pond.reciclabile + v_pond.biodegradabile;
    else
    select * into v_cheie from public.compozitie_fractii cf
      where (cf.sablon_uat_id is null or cf.sablon_uat_id = v_s.id)
        and (cf.profil_id is null or cf.profil_id = v_p.profil_id)
        and (cf.mediu is null or cf.mediu = v_mediu)
      order by (cf.sablon_uat_id is null), (cf.profil_id is null), (cf.mediu is null) limit 1;
    if v_cheie.id is null then raise exception 'Lipsește compoziția pe fracții pentru acest UAT.'; end if;
    select jsonb_object_agg(cf.categorie, jsonb_build_object('procent', cf.procent, 'sursa', cf.sursa)), sum(cf.procent)
      into v_pct, v_suma_pct
    from public.compozitie_fractii cf
    where cf.sablon_uat_id is not distinct from v_cheie.sablon_uat_id and cf.profil_id is not distinct from v_cheie.profil_id
      and cf.mediu is not distinct from v_cheie.mediu;
    end if;
    if v_suma_pct <> 100 or (select count(*) from jsonb_object_keys(v_pct)) <> 3 then
      raise exception 'Compoziția pe fracții trebuie să aibă cele 3 fracții și să însumeze 100 %%.';
    end if;

    -- Predările documentate pe fracții (fără codurile cu contract separat).
    select coalesce(sum(cantitate_kg) filter (where cod_deseu in ('20 01 08', '20 02 01')), 0),
           coalesce(sum(cantitate_kg) filter (where destinatie = 'reciclare' and cod_deseu not in ('20 01 08', '20 02 01')), 0),
           coalesce(sum(cantitate_kg) filter (where destinatie = 'rezidual' and cod_deseu not in ('20 01 08', '20 02 01')), 0)
      into v_doc_bio, v_doc_rec, v_doc_rez
    from public.predari where punct_lucru_id = p_punct and sursa = 'document' and extract(year from data) = p_an
      and not (cod_deseu = any (v_exclusi));

    v_kg_rec := greatest(v_norma_kg * (v_pct -> 'reciclabile' ->> 'procent')::numeric / 100, v_doc_rec);
    v_kg_bio := greatest(v_norma_kg * (v_pct -> 'biodegradabile' ->> 'procent')::numeric / 100, v_doc_bio);
    v_kg_rez := greatest(v_total - v_kg_rec - v_kg_bio, v_doc_rez, 0);
    v_total := v_kg_rec + v_kg_bio + v_kg_rez;
    v_rezidual := v_kg_rez;
    v_reciclat := v_kg_rec;
    v_suma := 0;

    for v_t in select tc.* from public.tarife_categorii tc where tc.sablon_uat_id = v_s.id order by tc.categorie loop
      v_kg_cat := case v_t.categorie when 'reciclabile' then v_kg_rec when 'biodegradabile' then v_kg_bio else v_kg_rez end;
      v_doc_cat := case v_t.categorie when 'reciclabile' then v_doc_rec when 'biodegradabile' then v_doc_bio else v_doc_rez end;
      v_dens_cat := coalesce(v_t.densitate_kg_m3,
                             public.densitate_cod(case v_t.categorie when 'reciclabile' then '15 01 06'
                                                                     when 'biodegradabile' then '20 01 08' else '20 03 01' end));
      v_mc_cat := v_kg_cat / v_dens_cat;
      v_vol_l := case v_t.categorie when 'reciclabile' then v_p.tomberon_reciclabile_l
                                    when 'biodegradabile' then v_p.tomberon_bio_l else v_p.tomberon_reziduale_l end;
      v_mc_total := v_mc_total + v_mc_cat;
      v_categorii := v_categorii || jsonb_build_object(
        'categorie', v_t.categorie,
        'procent', (v_pct -> v_t.categorie::text ->> 'procent')::numeric,
        'sursa_compozitie', v_pct -> v_t.categorie::text ->> 'sursa',
        'kg_norma', round(v_norma_kg * (v_pct -> v_t.categorie::text ->> 'procent')::numeric / 100, 2),
        'kg_documentat', round(v_doc_cat, 2),
        'kg', round(v_kg_cat, 2), 'densitate_kg_m3', v_dens_cat, 'mc', round(v_mc_cat, 4),
        'tarif_lei_m3', v_t.lei_m3, 'sursa_tarif', v_t.sursa,
        'tomberon_litri', v_vol_l, 'kg_pe_tomberon', round(v_vol_l / 1000.0 * v_dens_cat, 2),
        'pret_tomberon', round(v_vol_l / 1000.0 * v_t.lei_m3, 2),
        'nr_tomberoane', round(v_mc_cat / (v_vol_l / 1000.0), 1),
        'suma', round(v_mc_cat * v_t.lei_m3 * v_mult, 2));
      v_suma := v_suma + round(v_mc_cat * v_t.lei_m3 * v_mult, 2);
    end loop;
    if v_are_contract and not v_s.se_aplica_firmelor_cu_contract then v_suma := 0; end if;
    v_cantitate := v_mc_total;
    select (c ->> 'densitate_kg_m3')::numeric into v_densitate from jsonb_array_elements(v_categorii) c
      where c ->> 'categorie' = 'reziduale';
    v_densitate := coalesce(v_densitate, public.densitate_cod('20 03 01'), 350);
  end if;

  -- Indicatorii care scad față de anul anterior trebuie să aibă dovada încărcată; altfel declarația se blochează.
  select coalesce(array_agg(i.denumire), '{}') into v_fara_dovada
  from public.valori_indicatori vp
  join public.indicatori i on i.id = vp.indicator_id
  left join public.valori_indicatori vi on vi.punct_lucru_id = vp.punct_lucru_id and vi.indicator_id = vp.indicator_id and vi.an = p_an
  where vp.punct_lucru_id = p_punct and vp.an = p_an - 1
    and coalesce(vi.valoare, 0) < vp.valoare and vi.document_id is null;

  -- Față de declarația depusă: ce s-a schimbat. O scădere cere un document nou (altul decât cel din declarația depusă).
  if v_dep_det is not null then
    for v_prev in select * from jsonb_array_elements(coalesce(v_dep_det -> 'indicatori', '[]')) loop
      v_x := null;
      select t.x into v_x from (select jsonb_array_elements(v_detaliu) x) t
        where coalesce(t.x ->> 'indicator_id', '') = coalesce(v_prev ->> 'indicator_id', '-')
           or t.x ->> 'indicator' = v_prev ->> 'indicator' limit 1;
      if v_x is null then
        v_modificari := v_modificari || jsonb_build_object('indicator', v_prev ->> 'indicator', 'unitate', v_prev ->> 'unitate',
          'inainte', (v_prev ->> 'valoare')::numeric, 'acum', 0, 'document_id', null);
        v_fara_dovada := v_fara_dovada || (v_prev ->> 'indicator');
      elsif (v_x ->> 'valoare')::numeric <> (v_prev ->> 'valoare')::numeric then
        v_modificari := v_modificari || jsonb_build_object('indicator', v_prev ->> 'indicator', 'unitate', v_prev ->> 'unitate',
          'inainte', (v_prev ->> 'valoare')::numeric, 'acum', (v_x ->> 'valoare')::numeric, 'document_id', v_x ->> 'document_id');
        if (v_x ->> 'valoare')::numeric < (v_prev ->> 'valoare')::numeric
           and (v_x ->> 'document_id' is null or v_x ->> 'document_id' = v_prev ->> 'document_id') then
          v_fara_dovada := v_fara_dovada || (v_prev ->> 'indicator');
        end if;
      end if;
    end loop;
    for v_prev in select * from jsonb_array_elements(v_detaliu) loop
      if not exists (select 1 from jsonb_array_elements(coalesce(v_dep_det -> 'indicatori', '[]')) o
                     where coalesce(o ->> 'indicator_id', '') = coalesce(v_prev ->> 'indicator_id', '-')
                        or o ->> 'indicator' = v_prev ->> 'indicator') then
        v_modificari := v_modificari || jsonb_build_object('indicator', v_prev ->> 'indicator', 'unitate', v_prev ->> 'unitate',
          'inainte', 0, 'acum', (v_prev ->> 'valoare')::numeric, 'document_id', v_prev ->> 'document_id');
      end if;
    end loop;
    if (v_dep_det -> 'indicatori' -> 0 ->> 'zile') is not null
       and (v_dep_det -> 'indicatori' -> 0 ->> 'zile')::int <> v_p.zile_functionare_an then
      v_modificari := v_modificari || jsonb_build_object('indicator', 'Zile de funcționare pe an', 'unitate', 'zile',
        'inainte', (v_dep_det -> 'indicatori' -> 0 ->> 'zile')::int, 'acum', v_p.zile_functionare_an, 'document_id', null);
    end if;
  end if;
  select coalesce(array_agg(distinct x), '{}') into v_fara_dovada from unnest(v_fara_dovada) x;
  if cardinality(v_fara_dovada) > 0 then v_stare := 'lipsa_dovada'; end if;

  insert into public.estimari (firma_id, punct_lucru_id, an, sablon_uat_id, sursa_norme, total_kg, rezidual_kg, reciclat_kg,
                               densitate_kg_m3, cantitate_taxabila, unitate, suma, detaliu, stare)
  values (v_p.firma_id, p_punct, p_an, v_s.id, v_sursa, round(v_total, 2), round(v_rezidual, 2), round(v_reciclat, 2),
          v_densitate, round(v_cantitate, 4),
          case when jsonb_array_length(v_categorii) > 0 then 'm3'::public.unitate_tarif else v_s.unitate_tarif end, v_suma,
          jsonb_build_object('caen', v_p.cod_caen, 'norma_kg', round(v_norma_kg, 2), 'predat_documentat_kg', v_predat,
                             'coduri_contract_separat', v_exclusi, 'are_contract_operator', v_are_contract,
                             'multiplicator', v_mult, 'tarif', v_s.tarif, 'baza_taxare', v_s.baza_taxare,
                             'nu_e_necesara_declaratie', v_are_contract and not v_s.se_aplica_firmelor_cu_contract,
                             'indicatori', v_detaliu, 'fara_dovada', v_fara_dovada, 'categorii', v_categorii,
                             'mediu', v_mediu, 'fata_de_declaratia', v_dep.id, 'modificari', v_modificari),
          v_stare)
  returning id into v_id;
  return v_id;
end $$;

-- Declarația de impunere anuală (una pe an și punct de lucru) și declarațiile de impunere rectificative pe același an
-- (oricâte, fiecare document separat, cu număr și înregistrare proprii). Rectificativa se aplică de la luna schimbării:
-- lunile dinainte rămân ca în declarația depusă pe care o rectifică, lunile de la schimbare încolo se iau din noul calcul.
-- Pe fiecare lună și fracție se păstrează: kg declarate, kg de trecut în registru (fără ce s-a predat cu documente), lei.
create or replace function public.luni_estimare(p_estimare uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when jsonb_array_length(coalesce(e.detaliu -> 'categorii', '[]')) > 0 then
    (select jsonb_object_agg(c ->> 'categorie', jsonb_build_object(
       'kg', to_jsonb(array_fill((round((c ->> 'kg')::numeric / 12, 3))::numeric, array[12])),
       'registru', to_jsonb(array_fill((round(greatest((c ->> 'kg')::numeric - coalesce((c ->> 'kg_documentat')::numeric, 0), 0) / 12, 3))::numeric, array[12])),
       'lei', to_jsonb(array_fill((round(case when (e.detaliu ->> 'nu_e_necesara_declaratie')::boolean then 0 else (c ->> 'suma')::numeric end / 12, 4))::numeric, array[12]))))
     from jsonb_array_elements(e.detaliu -> 'categorii') c)
  else jsonb_build_object('reziduale', jsonb_build_object(
       'kg', to_jsonb(array_fill((round(e.total_kg / 12, 3))::numeric, array[12])),
       'registru', to_jsonb(array_fill((round(e.rezidual_kg / 12, 3))::numeric, array[12])),
       'lei', to_jsonb(array_fill((round(e.suma / 12, 4))::numeric, array[12]))))
  end
  from public.estimari e where e.id = p_estimare;
$$;

create or replace function public.total_luni(p_luni jsonb, p_cat text, p_camp text)
returns numeric language sql immutable set search_path = '' as $$
  select coalesce(sum(x::numeric), 0) from jsonb_array_elements_text(coalesce(p_luni -> p_cat -> p_camp, '[]')) x;
$$;

alter table declaratii add column aplicabila_de_la date, add column luni jsonb;

drop function public.genereaza_declaratie(uuid);
create or replace function public.genereaza_declaratie(p_estimare uuid, p_de_la date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.estimari; v_ant public.declaratii; v_dep public.declaratii; v_id uuid; v_dif jsonb; v_canal text;
  v_nou jsonb; v_luni jsonb := '{}'; v_cat text; v_camp text; v_arr jsonb; v_k int; v_m int; v_suma numeric; v_fractii jsonb := '[]';
  v_de_la date;
begin
  select * into v from public.estimari where id = p_estimare;
  if not found or not public.gestioneaza(v.firma_id) or not public.poate_scrie(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.stare = 'lipsa_dovada' then
    raise exception 'Încarcă dovada pentru indicatorii care au scăzut: %.',
      array_to_string(array(select jsonb_array_elements_text(v.detaliu -> 'fara_dovada')), ', ');
  end if;
  if (v.detaliu ->> 'nu_e_necesara_declaratie')::boolean then
    raise exception 'UAT-ul nu impune taxa firmelor cu contract la operator: nu e necesară declarația.';
  end if;
  select s.canal_depunere into v_canal from public.sabloane_uat s where s.id = v.sablon_uat_id;
  select * into v_ant from public.declaratii d where d.punct_lucru_id = v.punct_lucru_id and d.an = v.an
    order by d.versiune desc limit 1;
  select * into v_dep from public.declaratii d where d.punct_lucru_id = v.punct_lucru_id and d.an = v.an and d.stare = 'depusa'
    order by d.versiune desc limit 1;
  v_nou := public.luni_estimare(v.id);

  if v_dep.id is null then
    v_de_la := make_date(v.an, 1, 1);
    v_luni := v_nou;
  else
    if p_de_la is null then raise exception 'Alege luna de la care se aplică rectificativa.'; end if;
    if extract(year from p_de_la) <> v.an then raise exception 'Luna rectificativei trebuie să fie în anul %.', v.an; end if;
    v_de_la := date_trunc('month', p_de_la)::date;
    v_m := extract(month from v_de_la);
    for v_cat in select distinct k from (select jsonb_object_keys(v_nou) k union select jsonb_object_keys(coalesce(v_dep.luni, '{}'))) t loop
      foreach v_camp in array array['kg', 'registru', 'lei'] loop
        v_arr := '[]';
        for v_k in 1..12 loop
          v_arr := v_arr || case when v_k < v_m then coalesce(v_dep.luni -> v_cat -> v_camp -> (v_k - 1), '0')
                                 else coalesce(v_nou -> v_cat -> v_camp -> (v_k - 1), '0') end;
        end loop;
        v_luni := jsonb_set(v_luni, array[v_cat], coalesce(v_luni -> v_cat, '{}') || jsonb_build_object(v_camp, v_arr));
      end loop;
    end loop;
  end if;

  select round(coalesce(sum(public.total_luni(v_luni, k, 'lei')), 0), 2) into v_suma from jsonb_object_keys(v_luni) k;

  if v_dep.id is not null then
    for v_cat in select k from jsonb_object_keys(v_luni) k order by k loop
      v_fractii := v_fractii || jsonb_build_object('categorie', v_cat,
        'kg_initial', round(public.total_luni(v_dep.luni, v_cat, 'kg'), 2), 'kg_rectificat', round(public.total_luni(v_luni, v_cat, 'kg'), 2),
        'diferenta_kg', round(public.total_luni(v_luni, v_cat, 'kg') - public.total_luni(v_dep.luni, v_cat, 'kg'), 2),
        'lei_initial', round(public.total_luni(v_dep.luni, v_cat, 'lei'), 2), 'lei_rectificat', round(public.total_luni(v_luni, v_cat, 'lei'), 2),
        'diferenta_lei', round(public.total_luni(v_luni, v_cat, 'lei') - public.total_luni(v_dep.luni, v_cat, 'lei'), 2));
    end loop;
    v_dif := jsonb_build_object('suma_initiala', v_dep.suma, 'suma_rectificata', v_suma, 'diferenta', v_suma - v_dep.suma,
      'fractii', v_fractii, 'modificari', coalesce(v.detaliu -> 'modificari', '[]'),
      'rectifica_numar', v_dep.numar_inregistrare, 'rectifica_data', v_dep.depusa_la, 'aplicabila_de_la', v_de_la);
    if v_suma = v_dep.suma and jsonb_array_length(v_dif -> 'modificari') = 0
       and not exists (select 1 from jsonb_array_elements(v_fractii) f where (f ->> 'diferenta_kg')::numeric <> 0) then
      raise exception 'Nu s-a schimbat nimic față de declarația depusă (nr. %, %): nu e nevoie de rectificativă.',
        v_dep.numar_inregistrare, to_char(v_dep.depusa_la, 'DD.MM.YYYY');
    end if;
  end if;

  if v_ant.id is not null and v_ant.stare <> 'depusa' then
    -- Ciorna/generata se înlocuiește cu noul calcul.
    update public.declaratii set estimare_id = v.id, suma = v_suma, stare = 'generata', diferente = v_dif,
      rectifica_id = v_dep.id, canal_depunere = v_canal, aplicabila_de_la = v_de_la, luni = v_luni,
      tip = case when v_dep.id is null then 'initiala' else 'rectificativa' end::public.tip_declaratie
    where id = v_ant.id;
    return v_ant.id;
  end if;
  insert into public.declaratii (firma_id, punct_lucru_id, an, tip, estimare_id, suma, stare, versiune, rectifica_id, diferente,
                                 canal_depunere, aplicabila_de_la, luni)
  values (v.firma_id, v.punct_lucru_id, v.an,
          case when v_dep.id is null then 'initiala' else 'rectificativa' end::public.tip_declaratie,
          v.id, v_suma, 'generata', coalesce(v_ant.versiune, 0) + 1, v_dep.id, v_dif, v_canal, v_de_la, v_luni)
  returning id into v_id;
  return v_id;
end $$;

-- Registrul deșeurilor pe an, completat automat din declarația anuală și rectificativele confirmate:
-- cantitățile declarate se consideră predate operatorului UAT, lunar, pe fiecare fracție (fără ce s-a predat cu documente).
-- O rectificativă înlocuiește lunile de la data aplicării încolo (cele neconfirmate încă de operator).
create or replace function public.genereaza_predari_declarate(p_declaratie uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_d public.declaratii; v_p public.puncte_lucru; v_colector uuid; v_k int; v_n int := 0; v_m int;
  v_data date; v_cat text; v_cod text; v_kg numeric;
begin
  select * into v_d from public.declaratii where id = p_declaratie;
  if not found or not public.gestioneaza(v_d.firma_id) then raise exception 'Fără acces.'; end if;
  if v_d.confirmata_la is null then
    raise exception 'Declarația nu e încă confirmată: încarcă scanul declarației înregistrate la organul fiscal și dovada plății.';
  end if;
  select * into v_p from public.puncte_lucru where id = v_d.punct_lucru_id;
  select ct.colector_id into v_colector from public.contracte ct
    where ct.firma_id = v_d.firma_id and ct.tip = 'operator_uat' and ct.colector_id is not null
      and (ct.punct_lucru_id is null or ct.punct_lucru_id = v_p.id)
    order by ct.data desc limit 1;
  if v_colector is null then select u.operator_colector_id into v_colector from public.uat u where u.id = v_p.uat_id; end if;
  if v_colector is null then raise exception 'Nu știu operatorul UAT: adaugă contractul cu operatorul.'; end if;
  v_m := extract(month from coalesce(v_d.aplicabila_de_la, make_date(v_d.an, 1, 1)));

  delete from public.predari pr using public.declaratii d
    where pr.declaratie_id = d.id and d.punct_lucru_id = v_d.punct_lucru_id and d.an = v_d.an
      and d.id <> v_d.id and pr.confirmat_la is null and extract(month from pr.data) >= v_m;

  for v_cat in select k from jsonb_object_keys(coalesce(v_d.luni, '{}')) k loop
    v_cod := case v_cat when 'reciclabile' then '15 01 06' when 'biodegradabile' then '20 01 08' else '20 03 01' end;
    for v_k in 1..12 loop
      v_kg := (v_d.luni -> v_cat -> 'registru' ->> (v_k - 1))::numeric;
      continue when coalesce(v_kg, 0) <= 0;
      v_data := (make_date(v_d.an, v_k, 1) + interval '1 month - 1 day')::date;
      -- Luna are deja cantitatea din declarația în vigoare atunci (sau confirmată de operator): rămâne.
      continue when exists (select 1 from public.predari pr join public.declaratii d on d.id = pr.declaratie_id
                            where pr.sursa = 'declaratie' and pr.punct_lucru_id = v_d.punct_lucru_id and d.an = v_d.an
                              and pr.cod_deseu = v_cod and date_trunc('month', pr.data) = make_date(v_d.an, v_k, 1));
      insert into public.predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, sursa, declaratie_id, introdus_de)
      values (v_d.firma_id, v_d.punct_lucru_id, v_colector, v_cod, v_kg, v_data, 'declaratie', v_d.id, auth.uid());
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------------------
-- Confirmarea de către organul fiscal (cerut de Cristi, 12.12.2026)
-- Declarația (inițială sau rectificativă) e confirmată automat când are:
--   1) scanul/fotografia declarației înregistrate la organul fiscal (dovada depunerii) și
--   2) cel puțin o plată cu dovadă (pe declarație sau pe decizia ei de impunere).
-- Atunci cantitățile ei intră automat în registrul deșeurilor, pe fracții, și devin ponderea punctului de lucru.
-- ---------------------------------------------------------------------------
create or replace function public.confirma_declaratie(p_declaratie uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.declaratii; v_e public.estimari; v_total numeric; v_c jsonb; v_r numeric := 0; v_rec numeric := 0; v_b numeric := 0;
begin
  select * into v from public.declaratii where id = p_declaratie for update;
  if not found or not public.gestioneaza(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.confirmata_la is not null then return true; end if;
  if v.stare <> 'depusa' or v.dovada_document_id is null then return false; end if;
  if not exists (select 1 from public.plati pl
                 where pl.document_id is not null and pl.firma_id = v.firma_id
                   and (pl.declaratie_id = v.id or pl.decizie_id in (select z.id from public.decizii_impunere z where z.declaratie_id = v.id))) then
    return false;
  end if;
  update public.declaratii set confirmata_la = now() where id = v.id;

  select * into v_e from public.estimari where id = v.estimare_id;
  for v_c in select * from jsonb_array_elements(coalesce(v_e.detaliu -> 'categorii', '[]')) loop
    case v_c ->> 'categorie'
      when 'reziduale' then v_r := (v_c ->> 'kg')::numeric;
      when 'reciclabile' then v_rec := (v_c ->> 'kg')::numeric;
      else v_b := (v_c ->> 'kg')::numeric;
    end case;
  end loop;
  v_total := v_r + v_rec + v_b;
  if v_total > 0 then
    insert into public.ponderi_fractii (firma_id, punct_lucru_id, an, declaratie_id, reziduale, reciclabile, biodegradabile)
    values (v.firma_id, v.punct_lucru_id, v.an, v.id,
            round(100 - round(v_rec * 100 / v_total, 2) - round(v_b * 100 / v_total, 2), 2),
            round(v_rec * 100 / v_total, 2), round(v_b * 100 / v_total, 2));
  end if;
  perform public.genereaza_predari_declarate(v.id);
  return true;
end $$;

-- Atașează scanul/fotografia declarației înregistrate la organul fiscal (și după marcarea ca depusă).
create or replace function public.ataseaza_confirmare_fiscala(p_declaratie uuid, p_document uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.declaratii;
begin
  select * into v from public.declaratii where id = p_declaratie;
  if not found or not public.gestioneaza(v.firma_id) or not public.poate_scrie(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.stare <> 'depusa' then raise exception 'Marchează întâi declarația ca depusă (număr și dată de înregistrare).'; end if;
  if not exists (select 1 from public.documente d where d.id = p_document and d.firma_id = v.firma_id) then
    raise exception 'Documentul nu aparține firmei.';
  end if;
  update public.declaratii set dovada_document_id = p_document where id = p_declaratie and confirmata_la is null;
  return public.confirma_declaratie(p_declaratie);
end $$;

-- Înaintarea la organul fiscal (serviciul de impozite și taxe al UAT): firma depune PDF-ul pe canalul UAT-ului
-- și trece aici numărul și data înregistrării. Depusă = nu se mai modifică; orice schimbare = rectificativă.
-- Încearcă și confirmarea, dacă dovezile există deja.
create or replace function public.marcheaza_depusa(p_declaratie uuid, p_numar text, p_data date, p_dovada uuid default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.declaratii;
begin
  select * into v from public.declaratii where id = p_declaratie for update;
  if not found or not public.gestioneaza(v.firma_id) or not public.poate_scrie(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.stare = 'depusa' then raise exception 'Declarația e deja depusă. Pentru orice schimbare generează o rectificativă.'; end if;
  if coalesce(trim(p_numar), '') = '' then raise exception 'Numărul de înregistrare este obligatoriu.'; end if;
  if p_data is null or p_data > current_date then raise exception 'Data depunerii nu poate lipsi sau fi în viitor.'; end if;
  if v.rectifica_id is not null and p_data < (select d.depusa_la from public.declaratii d where d.id = v.rectifica_id) then
    raise exception 'Rectificativa nu poate fi depusă înaintea declarației pe care o rectifică.';
  end if;
  if p_dovada is not null and not exists (select 1 from public.documente d where d.id = p_dovada and d.firma_id = v.firma_id) then
    raise exception 'Dovada nu aparține firmei.';
  end if;
  update public.declaratii set stare = 'depusa', numar_inregistrare = trim(p_numar), depusa_la = p_data,
    dovada_document_id = coalesce(p_dovada, dovada_document_id)
  where id = p_declaratie;
  return public.confirma_declaratie(p_declaratie);
end $$;

-- Plata cu dovadă: verifică apartenența și încearcă automat confirmarea declarației.
create or replace function public.trg_plati_confirmare()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_decl uuid;
begin
  if new.declaratie_id is not null and not exists (select 1 from public.declaratii d where d.id = new.declaratie_id and d.firma_id = new.firma_id) then
    raise exception 'Declarația nu aparține firmei.';
  end if;
  if new.decizie_id is not null and not exists (select 1 from public.decizii_impunere z where z.id = new.decizie_id and z.firma_id = new.firma_id) then
    raise exception 'Decizia nu aparține firmei.';
  end if;
  if new.document_id is not null then
    v_decl := coalesce(new.declaratie_id, (select z.declaratie_id from public.decizii_impunere z where z.id = new.decizie_id));
    if v_decl is not null then perform public.confirma_declaratie(v_decl); end if;
  end if;
  return null;
end $$;
create trigger confirmare after insert or update on plati for each row execute function public.trg_plati_confirmare();


-- Contractele separate (alt operator, pe coduri) în registrul pe an: ce s-a predat efectiv, pe contract și cod.
create or replace view registru_contracte with (security_invoker = true) as
select ct.firma_id, pl.id punct_lucru_id, a.an, ct.id contract_id, ct.numar, ct.data,
       coalesce(c.denumire, cp.denumire) operator, coalesce(c.cui, cp.cui) operator_cui, cod.cod cod_deseu,
       coalesce((select sum(pr.cantitate_kg) from predari pr
                 where pr.contract_id = ct.id and pr.punct_lucru_id = pl.id and pr.cod_deseu = cod.cod
                   and pr.sursa = 'document' and extract(year from pr.data) = a.an), 0) cantitate_kg
from contracte ct
join puncte_lucru pl on pl.firma_id = ct.firma_id and (ct.punct_lucru_id is null or ct.punct_lucru_id = pl.id)
cross join lateral generate_series(extract(year from ct.data)::int,
                                   extract(year from coalesce(ct.valabil_pana_la, (current_date + interval '1 year')::date))::int) a (an)
cross join lateral unnest(ct.coduri_deseuri) cod (cod)
left join colectori c on c.id = ct.colector_id
left join colectori_propusi cp on cp.id = ct.colector_propus_id
where ct.tip = 'colector_separat';
grant select on registru_contracte to authenticated;

-- Registrul deșeurilor pe an: certifică cât deșeu a produs punctul de lucru (pe fracții) și cât a plătit
-- pentru salubrizare (plățile cu dovadă ale declarației anuale și ale rectificativelor din acel an).
-- Totalul din ambele surse (UAT prin declarația de impunere + contractele separate).
create or replace view registru_anual with (security_invoker = true) as
select r.*, coalesce(k.kg, 0) contracte_separate_kg, r.total_kg - coalesce(k.kg, 0) uat_kg
from (
with ev as (
  select e.firma_id, e.punct_lucru_id, extract(year from e.luna)::int an,
         sum(e.total_kg) filter (where e.cod_deseu = '20 03 01') reziduale_kg,
         sum(e.total_kg) filter (where e.cod_deseu <> '20 03 01' and e.cod_deseu not in ('20 01 08', '20 02 01')) reciclabile_kg,
         sum(e.total_kg) filter (where e.cod_deseu in ('20 01 08', '20 02 01')) biodegradabile_kg,
         sum(e.total_kg) total_kg
  from evidenta_lunara e group by 1, 2, 3
), dec as (
  select distinct on (d.punct_lucru_id, d.an) d.firma_id, d.punct_lucru_id, d.an, d.id declaratie_id, d.tip, d.versiune,
         d.suma, d.numar_inregistrare, d.depusa_la
  from declaratii d where d.confirmata_la is not null
  order by d.punct_lucru_id, d.an, d.versiune desc
), pl as (
  select d.punct_lucru_id, d.an, sum(p.suma) platit, count(*) nr_plati
  from plati p
  join declaratii d on d.id = coalesce(p.declaratie_id, (select z.declaratie_id from decizii_impunere z where z.id = p.decizie_id))
  where p.document_id is not null
  group by 1, 2
)
select coalesce(ev.firma_id, dec.firma_id) firma_id, coalesce(ev.punct_lucru_id, dec.punct_lucru_id) punct_lucru_id,
       coalesce(ev.an, dec.an) an,
       coalesce(ev.reziduale_kg, 0) reziduale_kg, coalesce(ev.reciclabile_kg, 0) reciclabile_kg,
       coalesce(ev.biodegradabile_kg, 0) biodegradabile_kg, coalesce(ev.total_kg, 0) total_kg,
       dec.declaratie_id, dec.tip, dec.versiune, dec.numar_inregistrare, dec.depusa_la,
       coalesce(dec.suma, 0) datorat, coalesce(pl.platit, 0) platit, coalesce(dec.suma, 0) - coalesce(pl.platit, 0) rest_de_plata
from ev
full join dec on dec.punct_lucru_id = ev.punct_lucru_id and dec.an = ev.an
left join pl on pl.punct_lucru_id = coalesce(ev.punct_lucru_id, dec.punct_lucru_id) and pl.an = coalesce(ev.an, dec.an)
) r
left join (select punct_lucru_id, an, sum(cantitate_kg) kg from registru_contracte group by 1, 2) k
  on k.punct_lucru_id = r.punct_lucru_id and k.an = r.an;
grant select on registru_anual to authenticated;
