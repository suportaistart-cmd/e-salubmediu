-- Tarifele firmei pe tip de deșeu (cerut de Cristi, 15.12.2026): firma introduce ea tariful din contractul sau
-- factura ei, pe fiecare tip de deșeu, și încarcă documentul ca dovadă; platforma doar calculează.
-- Lista e deschisă: pe lângă cele 3 fracții ale declarației (reziduale, reciclabile, biodegradabile), firma poate
-- adăuga orice alt tip de deșeu, pe codurile lui, chiar dacă nu îl preia operatorul de salubrizare.
-- Tarifele UAT-ului (tarife_categorii, sabloane_uat) rămân doar valori implicite, când firma nu are tariful ei.

create table tarife_firma (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid references puncte_lucru (id) on delete cascade,  -- null = toată firma
  categorie categorie_tomberon,                                         -- una din fracțiile declarației
  denumire text check (length(trim(denumire)) > 0),                     -- alt tip de deșeu
  coduri_deseuri text[] not null default '{}',
  unitate unitate_tarif not null,
  tarif numeric(12, 2) not null check (tarif > 0),                      -- lei, fără TVA
  -- Densitatea (kg/m³), doar la alt tip de deșeu. Fracțiile declarației au densitatea UAT-ului (SMID): la reciclabile
  -- ADI dă un singur preț și o singură densitate pe fracție (media tipurilor din ea), pentru că firmele nu cântăresc,
  -- iar operatorul facturează pe tomberon.
  densitate_kg_m3 numeric(8, 2) check (densitate_kg_m3 > 0),
  valabil_de_la date not null,
  valabil_pana_la date check (valabil_pana_la is null or valabil_pana_la >= valabil_de_la),
  sursa text not null check (length(trim(sursa)) > 0),                  -- ex. „Contract nr. 12/05.01.2027”
  document_id uuid not null references documente (id),
  adaugat_de uuid references utilizatori (id) default auth.uid(),
  adaugat_la timestamptz not null default now(),
  constraint tip_deseu check (
    (categorie is not null and denumire is null and coduri_deseuri = '{}' and densitate_kg_m3 is null)
    or (categorie is null and denumire is not null and cardinality(coduri_deseuri) > 0))
);
create index on tarife_firma (firma_id, categorie);
alter table tarife_firma enable row level security;
alter table tarife_firma force row level security;
create policy citire on tarife_firma for select to authenticated using (public.gestioneaza(firma_id));
create policy scriere on tarife_firma for all to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));
grant select, insert, update, delete on tarife_firma to authenticated;

create or replace function public.trg_tarife_firma()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.document_al_firmei(new.document_id, new.firma_id) then raise exception 'Documentul nu aparține firmei.'; end if;
  if new.punct_lucru_id is not null
     and not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
    raise exception 'Punctul de lucru nu aparține firmei.';
  end if;
  if exists (select 1 from unnest(new.coduri_deseuri) c where not exists (select 1 from public.coduri_deseuri d where d.cod = c)) then
    raise exception 'Cod de deșeu necunoscut.';
  end if;
  return new;
end $$;
create trigger verificare before insert or update on tarife_firma for each row execute function public.trg_tarife_firma();

-- Cât costă pe an fiecare alt tip de deșeu: predările documentate pe codurile lui × tariful firmei
-- (lei/t: kg / 1000; lei/m³: kg / densitate, cea trecută de firmă sau cea a codului).
create or replace function public.costuri_tarife_firma(p_firma uuid, p_an int)
returns table (tarif_id uuid, kg numeric, cantitate numeric, suma numeric)
language sql stable security invoker set search_path = '' as $$
  select t.id, coalesce(sum(p.cantitate_kg), 0),
         round(coalesce(sum(case when t.unitate = 'tona' then p.cantitate_kg / 1000
                                 else p.cantitate_kg / coalesce(t.densitate_kg_m3, public.densitate_cod(p.cod_deseu), 320) end), 0), 4),
         round(coalesce(sum(case when t.unitate = 'tona' then p.cantitate_kg / 1000
                                 else p.cantitate_kg / coalesce(t.densitate_kg_m3, public.densitate_cod(p.cod_deseu), 320) end), 0) * t.tarif, 2)
  from public.tarife_firma t
  left join public.predari p on p.firma_id = t.firma_id and p.sursa = 'document' and p.cod_deseu = any (t.coduri_deseuri)
    and (t.punct_lucru_id is null or p.punct_lucru_id = t.punct_lucru_id)
    and extract(year from p.data) = p_an and p.data >= t.valabil_de_la
    and (t.valabil_pana_la is null or p.data <= t.valabil_pana_la)
  where t.firma_id = p_firma and t.categorie is null
  group by t.id;
$$;
grant execute on function public.costuri_tarife_firma(uuid, int) to authenticated;

-- Calculul declarației folosește tariful firmei pe fiecare fracție; densitatea rămâne cea a UAT-ului.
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
  v_pond public.ponderi_fractii; v_sursa_pond text; v_lei_m3 numeric; v_suma_cat numeric;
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
  -- Se calculează pe fracții când UAT-ul are tarife pe fracții sau firma și-a introdus tarifele ei pe fracții.
  if exists (select 1 from public.tarife_categorii tc where tc.sablon_uat_id = v_s.id)
     or exists (select 1 from public.tarife_firma tf where tf.firma_id = v_p.firma_id and tf.categorie is not null
                and (tf.punct_lucru_id is null or tf.punct_lucru_id = p_punct)
                and tf.valabil_de_la <= make_date(p_an, 12, 31)
                and (tf.valabil_pana_la is null or tf.valabil_pana_la >= make_date(p_an, 1, 1))) then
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

    -- Tariful folosit pe fiecare fracție: cel introdus de firmă (din contractul sau factura ei; cel al punctului
    -- de lucru înaintea celui pe toată firma), altfel tariful UAT-ului pe fracție, altfel tariful unic al UAT-ului.
    -- Biodeșeurile fără tarif propriu iau tariful rezidualelor al firmei (HAG 34 ADI Dobrogea: reziduale inclusiv bio).
    for v_t in select k.categorie, tc.densitate_kg_m3,
                      coalesce(tf.unitate, case when tc.id is not null then 'm3'::public.unitate_tarif else v_s.unitate_tarif end) unitate,
                      coalesce(tf.tarif, tc.lei_m3, v_s.tarif) tarif,
                      case when tf.id is not null then 'Tariful firmei: ' || tf.sursa else coalesce(tc.sursa, v_s.sursa, 'Tariful UAT') end sursa,
                      tf.id tarif_firma_id, tf.document_id
               from unnest(enum_range(null::public.categorie_tomberon)) k (categorie)
               left join public.tarife_categorii tc on tc.sablon_uat_id = v_s.id and tc.categorie = k.categorie
               left join lateral (
                 select x.* from public.tarife_firma x
                 where x.firma_id = v_p.firma_id
                   and (x.categorie = k.categorie or (k.categorie = 'biodegradabile' and x.categorie = 'reziduale'))
                   and (x.punct_lucru_id is null or x.punct_lucru_id = p_punct)
                   and x.valabil_de_la <= make_date(p_an, 12, 31)
                   and (x.valabil_pana_la is null or x.valabil_pana_la >= make_date(p_an, 1, 1))
                 order by (x.categorie <> k.categorie), (x.punct_lucru_id is null), x.valabil_de_la desc, x.adaugat_la desc limit 1) tf on true
               order by k.categorie loop
      v_kg_cat := case v_t.categorie when 'reciclabile' then v_kg_rec when 'biodegradabile' then v_kg_bio else v_kg_rez end;
      v_doc_cat := case v_t.categorie when 'reciclabile' then v_doc_rec when 'biodegradabile' then v_doc_bio else v_doc_rez end;
      v_dens_cat := coalesce(v_t.densitate_kg_m3,
                             public.densitate_cod(case v_t.categorie when 'reciclabile' then '15 01 06'
                                                                     when 'biodegradabile' then '20 01 08' else '20 03 01' end));
      v_mc_cat := v_kg_cat / v_dens_cat;
      -- Tariful în lei/t se trece și în lei/m³ (× densitate), ca să se vadă prețul unui tomberon.
      v_lei_m3 := case when v_t.unitate = 'tona' then v_t.tarif * v_dens_cat / 1000 else v_t.tarif end;
      v_suma_cat := round(case when v_t.unitate = 'tona' then v_kg_cat / 1000 * v_t.tarif else v_mc_cat * v_t.tarif end * v_mult, 2);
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
        'tarif_lei_m3', round(v_lei_m3, 2), 'sursa_tarif', v_t.sursa, 'tarif', v_t.tarif, 'unitate_tarif', v_t.unitate,
        'tarif_firma_id', v_t.tarif_firma_id, 'document_tarif_id', v_t.document_id,
        'tomberon_litri', v_vol_l, 'kg_pe_tomberon', round(v_vol_l / 1000.0 * v_dens_cat, 2),
        'pret_tomberon', round(v_vol_l / 1000.0 * v_lei_m3, 2),
        'nr_tomberoane', round(v_mc_cat / (v_vol_l / 1000.0), 1),
        'suma', v_suma_cat);
      v_suma := v_suma + v_suma_cat;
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

-- Cristi (15.12.2026): toate calculele pe valorile 2027. HAG 34 ADI Dobrogea are biodeșeurile în categoria
-- „reziduale, inclusiv biodeșeuri”, deci densitatea bio pe 2027 e cea a rezidualelor: 0,35 t/m³ (și Anexa 5 ADI
-- calculează bio în rezidual la 0,35 t/m³).
update tarife_categorii tc set densitate_kg_m3 = 350,
  sursa = tc.sursa || '; densitate bio 2027 = reziduale 0,35 t/m³ (HAG 34: reziduale inclusiv biodeșeuri)'
from sabloane_uat s join uat u on u.id = s.uat_id
where tc.sablon_uat_id = s.id and tc.categorie = 'biodegradabile'
  and u.judet = 'Constanța' and u.denumire = 'Murfatlar' and s.valabil_de_la = '2027-01-01';
