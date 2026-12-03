-- Fără aprobări manuale: scăderea indicatorilor trece automat dacă are dovada încărcată
-- (REVISAL, contract etc.); fără dovadă, declarația nu se poate genera.
drop function if exists public.aproba_estimare(uuid, text);
alter type stare_estimare rename value 'in_aprobare' to 'lipsa_dovada';

create or replace function public.calculeaza_estimare(p_punct uuid, p_an int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_p public.puncte_lucru; v_s public.sabloane_uat; v_id uuid;
  v_detaliu jsonb := '[]'; v_norma_kg numeric := 0; v_r record; v_norma public.norme; v_sursa text := 'HCL';
  v_predat numeric; v_reciclat numeric; v_total numeric; v_rezidual numeric; v_taxabil_kg numeric;
  v_densitate numeric; v_cantitate numeric; v_suma numeric; v_are_contract boolean; v_mult numeric;
  v_fara_dovada text[]; v_stare public.stare_estimare := 'valida'; v_exclusi text[];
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
          v_densitate, round(v_cantitate, 4), v_s.unitate_tarif, v_suma,
          jsonb_build_object('caen', v_p.cod_caen, 'norma_kg', round(v_norma_kg, 2), 'predat_documentat_kg', v_predat,
                             'coduri_contract_separat', v_exclusi, 'are_contract_operator', v_are_contract,
                             'multiplicator', v_mult, 'tarif', v_s.tarif, 'baza_taxare', v_s.baza_taxare,
                             'nu_e_necesara_declaratie', v_are_contract and not v_s.se_aplica_firmelor_cu_contract,
                             'indicatori', v_detaliu, 'fara_dovada', v_fara_dovada),
          v_stare)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.genereaza_declaratie(p_estimare uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.estimari; v_ant public.declaratii; v_id uuid;
begin
  select * into v from public.estimari where id = p_estimare;
  if not found or not public.gestioneaza(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.stare = 'lipsa_dovada' then raise exception 'Încarcă dovada pentru indicatorii care au scăzut: %.', array_to_string(array(select jsonb_array_elements_text(v.detaliu -> 'fara_dovada')), ', '); end if;
  if (v.detaliu ->> 'nu_e_necesara_declaratie')::boolean then
    raise exception 'UAT-ul nu impune taxa firmelor cu contract la operator: nu e necesară declarația.';
  end if;
  select * into v_ant from public.declaratii d where d.punct_lucru_id = v.punct_lucru_id and d.an = v.an
    order by d.versiune desc limit 1;
  if v_ant.id is not null and v_ant.stare <> 'depusa' then
    -- ciorna/generata se înlocuiește cu noua estimare
    update public.declaratii set estimare_id = v.id, suma = v.suma, stare = 'generata' where id = v_ant.id;
    return v_ant.id;
  end if;
  insert into public.declaratii (firma_id, punct_lucru_id, an, tip, estimare_id, suma, stare, versiune)
  values (v.firma_id, v.punct_lucru_id, v.an,
          case when v_ant.id is null then 'initiala' else 'rectificativa' end::public.tip_declaratie,
          v.id, v.suma, 'generata', coalesce(v_ant.versiune, 0) + 1)
  returning id into v_id;
  return v_id;
end $$;
