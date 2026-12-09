-- Tarife pe categorii de tomberoane (reciclabile / reziduale / biodegradabile), în lei/m³, fiecare cu densitatea ei.
-- Declarația de impunere arată, pe fiecare categorie: kg → m³ (densitate) → tomberoane, cu prețul unui
-- tomberon = volumul lui × tarif. Platforma nu aplică reguli HCL; doar furnizează datele.

create type categorie_tomberon as enum ('reciclabile', 'reziduale', 'biodegradabile');

create table tarife_categorii (
  id uuid primary key default gen_random_uuid(),
  sablon_uat_id uuid not null references sabloane_uat (id) on delete cascade,
  categorie categorie_tomberon not null,
  lei_m3 numeric(12, 2) not null check (lei_m3 > 0),   -- fără TVA
  densitate_kg_m3 numeric(8, 2),                      -- null = tabelul densitati
  sursa text not null,
  unique (sablon_uat_id, categorie)
);
alter table tarife_categorii enable row level security;
alter table tarife_categorii force row level security;
create policy citire on tarife_categorii for select to authenticated using (true);
create policy scriere_admin on tarife_categorii for all to authenticated
  using (public.este_admin_platforma()) with check (public.este_admin_platforma());

-- Tomberonul folosit de punctul de lucru pe fiecare categorie (litri).
alter table puncte_lucru
  add column tomberon_reziduale_l int not null default 240 check (tomberon_reziduale_l in (120, 240, 660, 1100)),
  add column tomberon_reciclabile_l int not null default 240 check (tomberon_reciclabile_l in (120, 240, 660, 1100)),
  add column tomberon_bio_l int not null default 240 check (tomberon_bio_l in (120, 240, 660, 1100));

-- Densități implicite: valorile SMID confirmate de ADI Dobrogea conform Ord. ANRSC 640/2022
-- (reciclabile 0,15 t/m³, reziduale 0,35 t/m³, biodeșeuri 0,45 t/m³; caiet de sarcini colectare Z1 p. 54).
update densitati set kg_m3 = 350, surse = 'SMID ADI Dobrogea, Ord. ANRSC 640/2022; ' || coalesce(surse, '')
  where fractie = 'Reziduale, amestec';
update densitati set kg_m3 = 150, surse = 'SMID ADI Dobrogea, Ord. ANRSC 640/2022; ' || coalesce(surse, '')
  where fractie = 'Reciclabile amestecate';
update densitati set kg_m3 = 450, surse = 'SMID ADI Dobrogea (caiet de sarcini colectare Z1 p. 54), Ord. ANRSC 640/2022; ' || coalesce(surse, '')
  where fractie = 'Resturi alimentare';

-- Murfatlar, noncasnici, doar zona urbană, HAG 34, din 01.01.2027.
-- Tarifele se trec în declarația de impunere a tuturor firmelor (cerut de Cristi, 09.12.2026).
-- Sursa: adresa ADI Dobrogea nr. 3383/27.11.2026 și macheta HAG 34. Tarife fără TVA.
with s as (
  insert into sabloane_uat (uat_id, valabil_de_la, unitate_tarif, tarif, se_aplica_firmelor_cu_contract, sursa, verificat)
  select id, '2027-01-01', 'm3', 269.00, true,
         'HAG 34, adresa ADI Dobrogea 3383/27.11.2026; noncasnici, doar zona urbană; tarife fără TVA', true
  from uat where judet = 'Constanța' and denumire = 'Murfatlar'
  returning id
)
-- Colectare separată pe 3 fracții (Murfatlar și Siminoc, SMID ADI Dobrogea); bio are tariful rezidualelor
-- (HAG 34: „reziduale, inclusiv bio”).
-- Densități: cele raportate în SMID, ADI Dobrogea Zona 1 (caietul de sarcini colectare p. 54 și Anexa 11 Tarife):
-- reciclabile 0,15 t/m³, reziduale 0,35 t/m³, biodeșeuri 0,45 t/m³.
insert into tarife_categorii (sablon_uat_id, categorie, lei_m3, densitate_kg_m3, sursa)
select s.id, v.categorie::categorie_tomberon, v.lei_m3, v.densitate,
       'HAG 34, adresa ADI Dobrogea 3383/27.11.2026; densitate SMID: caiet de sarcini colectare ADI Z1 p. 54, Anexa 11 Tarife'
from s, (values ('reciclabile', 310.52, 150), ('reziduale', 269.00, 350), ('biodegradabile', 269.00, 450)) v (categorie, lei_m3, densitate);

-- Murfatlar 2026 (01.01–31.12.2026), pentru comparație, noncasnici: tarif colectare × densitate, fără TVA.
-- Tarife lei/t din Anexa 11 Tarife, contract colectare Zona 1 ADI Dobrogea (în vigoare): reciclabile 500,10,
-- reziduale 336,14, biodeșeuri 307,91; densități din caietul de sarcini colectare Zona 1, p. 54:
-- reziduale 350, biodeșeuri 450 kg/m³; reciclabile 150 kg/m³ (refăcut din tariful 75,02 = 500,10 × 0,15).
with s as (
  insert into sabloane_uat (uat_id, valabil_de_la, valabil_pana_la, unitate_tarif, tarif, se_aplica_firmelor_cu_contract, sursa, verificat)
  select id, '2026-01-01', '2026-12-31', 'm3', 117.65, true,
         'Tarife 2026 colectare × densitate, contract colectare Zona 1 ADI Dobrogea (Anexa 11, caiet de sarcini p. 54); noncasnici; fără TVA', true
  from uat where judet = 'Constanța' and denumire = 'Murfatlar'
  returning id
)
insert into tarife_categorii (sablon_uat_id, categorie, lei_m3, densitate_kg_m3, sursa)
select s.id, v.categorie::categorie_tomberon, v.lei_m3, v.densitate,
       'ADI Dobrogea Zona 1: Anexa 11 Tarife (lei/t) × densitate din caietul de sarcini colectare p. 54'
from s, (values ('reciclabile', 75.02, 150), ('reziduale', 117.65, 350), ('biodegradabile', 138.56, 450)) v (categorie, lei_m3, densitate);

create or replace function public.calculeaza_estimare(p_punct uuid, p_an int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_p public.puncte_lucru; v_s public.sabloane_uat; v_id uuid;
  v_detaliu jsonb := '[]'; v_norma_kg numeric := 0; v_r record; v_norma public.norme; v_sursa text := 'HCL';
  v_predat numeric; v_reciclat numeric; v_total numeric; v_rezidual numeric; v_taxabil_kg numeric;
  v_densitate numeric; v_cantitate numeric; v_suma numeric; v_are_contract boolean; v_mult numeric;
  v_fara_dovada text[]; v_stare public.stare_estimare := 'valida'; v_exclusi text[];
  v_t record; v_categorii jsonb := '[]'; v_kg_cat numeric; v_dens_cat numeric; v_mc_cat numeric; v_vol_l int; v_mc_total numeric := 0; v_bio numeric := 0; v_bio_reciclat numeric := 0;
begin
  select * into v_p from public.puncte_lucru where id = p_punct;
  if not found or not public.gestioneaza(v_p.firma_id) then raise exception 'Fără acces la punctul de lucru.'; end if;
  if v_p.profil_id is null then raise exception 'Alege profilul de activitate al punctului de lucru.'; end if;
  v_s := public.sablon_valabil(v_p.uat_id, p_an);
  if v_s.id is null then raise exception 'Nu există încă regulile UAT-ului pentru anul %.', p_an; end if;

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
      'indicator', v_r.denumire, 'unitate', v_r.unitate, 'valoare', v_r.valoare, 'kg_pe_zi', v_norma.kg_pe_zi,
      'zile', v_p.zile_functionare_an, 'kg_an', round(v_r.valoare * v_norma.kg_pe_zi * v_p.zile_functionare_an, 2),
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

  -- Tarife pe categorii de tomberoane (lei/m³): fiecare categorie cu densitatea ei;
  -- prețul unui tomberon = volumul lui × tarif, greutatea lui = volumul × densitate.
  if exists (select 1 from public.tarife_categorii tc where tc.sablon_uat_id = v_s.id) then
    v_suma := 0;
    -- Biodegradabilele: predările documentate pe codurile bio (20 01 08, 20 02 01).
    select coalesce(sum(cantitate_kg), 0), coalesce(sum(cantitate_kg) filter (where destinatie = 'reciclare'), 0)
      into v_bio, v_bio_reciclat
    from public.predari where punct_lucru_id = p_punct and sursa = 'document' and extract(year from data) = p_an
      and cod_deseu in ('20 01 08', '20 02 01');
    for v_t in select tc.* from public.tarife_categorii tc where tc.sablon_uat_id = v_s.id order by tc.categorie loop
      v_kg_cat := case v_t.categorie when 'reciclabile' then greatest(v_reciclat - v_bio_reciclat, 0)
                                     when 'biodegradabile' then v_bio
                                     else greatest(v_total - greatest(v_reciclat - v_bio_reciclat, 0) - v_bio, 0) end;
      v_dens_cat := coalesce(v_t.densitate_kg_m3,
                             public.densitate_cod(case v_t.categorie when 'reciclabile' then '15 01 06'
                                                                     when 'biodegradabile' then '20 01 08' else '20 03 01' end));
      v_mc_cat := v_kg_cat / v_dens_cat;
      v_vol_l := case v_t.categorie when 'reciclabile' then v_p.tomberon_reciclabile_l
                                    when 'biodegradabile' then v_p.tomberon_bio_l else v_p.tomberon_reziduale_l end;
      v_mc_total := v_mc_total + v_mc_cat;
      v_categorii := v_categorii || jsonb_build_object(
        'categorie', v_t.categorie, 'kg', round(v_kg_cat, 2), 'densitate_kg_m3', v_dens_cat, 'mc', round(v_mc_cat, 4),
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
                             'indicatori', v_detaliu, 'fara_dovada', v_fara_dovada, 'categorii', v_categorii),
          v_stare)
  returning id into v_id;
  return v_id;
end $$;

