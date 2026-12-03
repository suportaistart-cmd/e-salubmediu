-- SalubMediu: logica impusă în baza de date (funcții pe server și triggere).

alter table uat add column operator_colector_id uuid references colectori (id);

-- ---------------------------------------------------------------------------
-- Utilizator nou din Supabase Auth
-- ---------------------------------------------------------------------------
create or replace function public.trg_utilizator_nou()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.utilizatori (id, email, nume)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'nume', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger utilizator_nou after insert on auth.users
  for each row execute function public.trg_utilizator_nou();

-- ---------------------------------------------------------------------------
-- Firme și membri
-- ---------------------------------------------------------------------------
create or replace function public.creeaza_firma(p_cui text, p_denumire text, p_nr_reg_com text default null, p_sediu text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_cui text := upper(regexp_replace(coalesce(p_cui, ''), '\s|^RO', '', 'gi'));
begin
  if auth.uid() is null then raise exception 'Trebuie să fii autentificat.'; end if;
  if v_cui !~ '^[0-9]{2,10}$' then raise exception 'CUI invalid.'; end if;
  if exists (select 1 from public.firme where cui = v_cui) then
    raise exception 'Firma cu acest CUI există deja. Cere o invitație de la administratorul ei.';
  end if;
  insert into public.firme (cui, denumire, nr_reg_com, sediu) values (v_cui, p_denumire, p_nr_reg_com, p_sediu)
  returning id into v_id;
  insert into public.apartenente (utilizator_id, firma_id, rol, acordat_de) values (auth.uid(), v_id, 'admin_firma', auth.uid());
  return v_id;
end $$;

create or replace function public.accepta_invitatie(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.invitatii; v_email text;
begin
  select * into v from public.invitatii where token = p_token for update;
  if not found or v.acceptata_la is not null or v.expira_la < now() then
    raise exception 'Invitația nu mai este valabilă.';
  end if;
  select email into v_email from public.utilizatori where id = auth.uid();
  if lower(v_email) <> lower(v.email) then raise exception 'Invitația este pentru altă adresă de e-mail.'; end if;
  insert into public.apartenente (utilizator_id, firma_id, rol, acordat_de)
  values (auth.uid(), v.firma_id, v.rol, v.creat_de)
  on conflict (utilizator_id, firma_id) where revocat_la is null do update set rol = excluded.rol;
  update public.invitatii set acceptata_la = now() where id = v.id;
  return v.firma_id;
end $$;

create or replace function public.revoca_membru(p_apartenenta uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.apartenente;
begin
  select * into v from public.apartenente where id = p_apartenenta;
  if not found or not public.are_rol(v.firma_id, array['admin_firma']::public.rol_firma[]) then
    raise exception 'Doar administratorul firmei poate revoca accesul.';
  end if;
  if v.rol = 'admin_firma' and (select count(*) from public.apartenente
      where firma_id = v.firma_id and rol = 'admin_firma' and revocat_la is null) = 1 then
    raise exception 'Firma trebuie să aibă cel puțin un administrator.';
  end if;
  update public.apartenente set revocat_la = now() where id = p_apartenenta;
end $$;

create or replace function public.seteaza_puncte_operator(p_apartenenta uuid, p_puncte uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v public.apartenente;
begin
  select * into v from public.apartenente where id = p_apartenenta;
  if not found or not public.are_rol(v.firma_id, array['admin_firma']::public.rol_firma[]) then
    raise exception 'Doar administratorul firmei poate schimba accesul.';
  end if;
  update public.apartenente set puncte_lucru_permise = p_puncte where id = p_apartenenta;
end $$;

-- Abonamentul și cabinetul se schimbă doar de administratorul platformei.
create or replace function public.trg_firme_protejat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- auth.uid() null = cheia de serviciu (joburi, administrare), nu un utilizator al aplicației
  if auth.uid() is not null and not public.este_admin_platforma() and (
       new.stare_abonament is distinct from old.stare_abonament
    or new.abonament_pana_la is distinct from old.abonament_pana_la
    or new.cabinet_id is distinct from old.cabinet_id
    or new.cui is distinct from old.cui) then
    raise exception 'Abonamentul, cabinetul și CUI-ul se schimbă doar de administratorul platformei.';
  end if;
  return new;
end $$;
create trigger firme_protejat before update on firme for each row execute function public.trg_firme_protejat();

-- ---------------------------------------------------------------------------
-- Jurnal de modificări (doar adăugare)
-- ---------------------------------------------------------------------------
create or replace function public.trg_jurnal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_firma uuid; v_id uuid;
begin
  if tg_op = 'DELETE' then v_firma := old.firma_id; v_id := old.id;
  else v_firma := new.firma_id; v_id := new.id; end if;
  insert into public.jurnal_modificari (firma_id, tabel, rand_id, utilizator_id, operatie, valoare_veche, valoare_noua, motiv)
  values (v_firma, tg_table_name, v_id, auth.uid(), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          nullif(current_setting('salub.motiv', true), ''));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['predari','valori_indicatori','puncte_lucru','contracte','declaratii','decizii_impunere','plati','estimari']
  loop
    execute format('create trigger jurnal after insert or update or delete on public.%I
                    for each row execute function public.trg_jurnal()', t);
  end loop;
end $$;

create or replace function public.trg_jurnal_imuabil()
returns trigger language plpgsql as $$
begin
  raise exception 'Jurnalul de modificări nu se poate modifica sau șterge.';
end $$;
create trigger imuabil before update or delete on jurnal_modificari
  for each row execute function public.trg_jurnal_imuabil();

-- ---------------------------------------------------------------------------
-- Predări
-- ---------------------------------------------------------------------------
create or replace function public.autorizatie_valabila(p_colector uuid, p_cod text, p_data date)
returns public.autorizatii_colectori language sql stable security definer set search_path = '' as $$
  select a.* from public.autorizatii_colectori a
  where a.colector_id = p_colector and p_cod = any (a.coduri_deseuri)
    and (a.valabil_de_la is null or a.valabil_de_la <= p_data) and a.valabil_pana_la >= p_data
  order by a.valabil_pana_la desc limit 1;
$$;

-- Răspunde doar dacă documentul e deja înregistrat (la orice firmă), fără să spună unde.
create or replace function public.document_deja_folosit(p_colector uuid, p_tip text, p_numar text, p_cod text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.predari p
                 where p.sursa = 'document' and p.colector_id = p_colector
                   and lower(p.tip_document) = lower(p_tip) and lower(p.numar_document) = lower(p_numar)
                   and p.cod_deseu = p_cod);
$$;

create or replace function public.luna_inchisa(p_punct uuid, p_data date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.luni_inchise l
                 where l.punct_lucru_id = p_punct and l.luna = date_trunc('month', p_data)::date);
$$;

create or replace function public.trg_predari_verificare()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_aut public.autorizatii_colectori; v_corectura boolean := coalesce(current_setting('salub.corectura', true), '') = 'da';
begin
  -- Confirmarea lunară a predărilor din declarație e permisă oricând.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'confirmat_la') = (to_jsonb(old) - 'confirmat_la') then return new; end if;
  if tg_op in ('UPDATE', 'DELETE') and public.luna_inchisa(old.punct_lucru_id, old.data) and not v_corectura then
    raise exception 'Luna este închisă. Folosește corectura cu motiv.';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  if public.luna_inchisa(new.punct_lucru_id, new.data) and not v_corectura and new.sursa = 'document' then
    raise exception 'Luna este închisă. Folosește corectura cu motiv.';
  end if;
  if not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
    raise exception 'Punctul de lucru nu aparține firmei.';
  end if;
  if new.contract_id is not null and not exists (select 1 from public.contracte c where c.id = new.contract_id and c.firma_id = new.firma_id) then
    raise exception 'Contractul nu aparține firmei.';
  end if;
  if new.colector_propus_id is not null and not exists (select 1 from public.colectori_propusi c where c.id = new.colector_propus_id and c.firma_id = new.firma_id) then
    raise exception 'Colectorul propus nu aparține firmei.';
  end if;
  if new.sursa = 'document' and new.data > current_date then raise exception 'Data predării nu poate fi în viitor.'; end if;

  -- Destinația: reciclare doar cu autorizație valabilă pentru cod la data predării.
  new.avertisment := null;
  if new.colector_id is null then
    new.destinatie := 'rezidual';
    new.avertisment := 'Colector nevalidat încă: predarea rămâne la rezidual.';
  else
    v_aut := public.autorizatie_valabila(new.colector_id, new.cod_deseu, new.data);
    if v_aut.id is null then
      new.destinatie := 'rezidual';
      new.avertisment := 'Colectorul nu avea autorizație valabilă pentru acest cod la data predării.';
    else
      new.operatie := coalesce(new.operatie, v_aut.operatii[1]);
      new.destinatie := case when new.cod_deseu = '20 03 01' then 'rezidual' else 'reciclare' end;
    end if;
  end if;

  if tg_op = 'INSERT' and new.sursa = 'document' then
    new.anexa3_numar := coalesce((select max(p.anexa3_numar) from public.predari p
                                  where p.firma_id = new.firma_id and extract(year from p.data) = extract(year from new.data)), 0) + 1;
  end if;
  return new;
end $$;

create trigger verificare before insert or update or delete on predari
  for each row execute function public.trg_predari_verificare();

-- Corectură într-o lună închisă: cere motiv, scrie în jurnal.
create or replace function public.corecteaza_predare(p_id uuid, p_cantitate_kg numeric, p_motiv text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.predari;
begin
  select * into v from public.predari where id = p_id;
  if not found or not public.gestioneaza(v.firma_id) then raise exception 'Fără drept de corectură.'; end if;
  if coalesce(trim(p_motiv), '') = '' then raise exception 'Motivul corecturii este obligatoriu.'; end if;
  perform set_config('salub.corectura', 'da', true);
  perform set_config('salub.motiv', p_motiv, true);
  update public.predari set cantitate_kg = p_cantitate_kg where id = p_id;
  perform set_config('salub.corectura', '', true);
  perform set_config('salub.motiv', '', true);
end $$;

create or replace function public.inchide_luna(p_punct uuid, p_luna date)
returns void language plpgsql security definer set search_path = '' as $$
declare v_firma uuid;
begin
  select firma_id into v_firma from public.puncte_lucru where id = p_punct;
  if v_firma is null or not public.gestioneaza(v_firma) then raise exception 'Doar administratorul firmei sau consultantul închide luna.'; end if;
  insert into public.luni_inchise (firma_id, punct_lucru_id, luna, inchisa_de)
  values (v_firma, p_punct, date_trunc('month', p_luna)::date, auth.uid()) on conflict do nothing;
end $$;

-- Greutatea din volum (pubele, containere), cu densitatea fracției.
create or replace function public.densitate_cod(p_cod text)
returns numeric language sql stable security definer set search_path = '' as $$
  select d.kg_m3 from public.densitati d where p_cod = any (d.coduri) limit 1;
$$;

create or replace function public.kg_din_volum(p_cod text, p_litri numeric)
returns numeric language sql stable as $$
  select round(p_litri / 1000 * public.densitate_cod(p_cod), 3);
$$;

-- ---------------------------------------------------------------------------
-- Estimarea din norme (obiectivul 1)
-- ---------------------------------------------------------------------------
create or replace function public.sablon_valabil(p_uat uuid, p_an int)
returns public.sabloane_uat language sql stable security definer set search_path = '' as $$
  select s.* from public.sabloane_uat s
  where s.uat_id = p_uat and s.valabil_de_la <= make_date(p_an, 12, 31)
    and (s.valabil_pana_la is null or s.valabil_pana_la >= make_date(p_an, 1, 1))
  order by s.valabil_de_la desc limit 1;
$$;

create or replace function public.calculeaza_estimare(p_punct uuid, p_an int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_p public.puncte_lucru; v_s public.sabloane_uat; v_id uuid;
  v_detaliu jsonb := '[]'; v_norma_kg numeric := 0; v_r record; v_norma public.norme; v_sursa text := 'HCL';
  v_predat numeric; v_reciclat numeric; v_total numeric; v_rezidual numeric; v_taxabil_kg numeric;
  v_densitate numeric; v_cantitate numeric; v_suma numeric; v_are_contract boolean; v_mult numeric;
  v_prev public.estimari; v_stare public.stare_estimare := 'valida'; v_exclusi text[];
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

  -- Scădere de peste 20% față de ultima estimare a anului anterior, fără schimbare de CAEN: cere aprobare.
  select * into v_prev from public.estimari e where e.punct_lucru_id = p_punct and e.an = p_an - 1
    order by e.calculat_la desc limit 1;
  if v_prev.id is not null and v_total < v_prev.total_kg * 0.8
     and coalesce(v_prev.detaliu ->> 'caen', '') = coalesce(v_p.cod_caen, '') then
    v_stare := 'in_aprobare';
  end if;

  insert into public.estimari (firma_id, punct_lucru_id, an, sablon_uat_id, sursa_norme, total_kg, rezidual_kg, reciclat_kg,
                               densitate_kg_m3, cantitate_taxabila, unitate, suma, detaliu, stare)
  values (v_p.firma_id, p_punct, p_an, v_s.id, v_sursa, round(v_total, 2), round(v_rezidual, 2), round(v_reciclat, 2),
          v_densitate, round(v_cantitate, 4), v_s.unitate_tarif, v_suma,
          jsonb_build_object('caen', v_p.cod_caen, 'norma_kg', round(v_norma_kg, 2), 'predat_documentat_kg', v_predat,
                             'coduri_contract_separat', v_exclusi, 'are_contract_operator', v_are_contract,
                             'multiplicator', v_mult, 'tarif', v_s.tarif, 'baza_taxare', v_s.baza_taxare,
                             'nu_e_necesara_declaratie', v_are_contract and not v_s.se_aplica_firmelor_cu_contract,
                             'indicatori', v_detaliu),
          v_stare)
  returning id into v_id;
  return v_id;
end $$;

-- Aprobarea scăderii: consultantul firmei sau administratorul platformei, niciodată administratorul firmei.
create or replace function public.aproba_estimare(p_id uuid, p_motiv text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.estimari;
begin
  select * into v from public.estimari where id = p_id;
  if not found or v.stare <> 'in_aprobare' then raise exception 'Estimarea nu așteaptă aprobare.'; end if;
  if not (public.are_rol(v.firma_id, array['consultant']::public.rol_firma[]) or public.este_admin_platforma()) then
    raise exception 'Scăderea se aprobă de consultantul firmei sau de administratorul platformei.';
  end if;
  if coalesce(trim(p_motiv), '') = '' then raise exception 'Motivul aprobării este obligatoriu.'; end if;
  update public.estimari set stare = 'aprobata', motiv_aprobare = p_motiv, aprobat_de = auth.uid(), aprobat_la = now()
  where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Declarația, decizia de impunere, predările din declarație
-- ---------------------------------------------------------------------------
create or replace function public.genereaza_declaratie(p_estimare uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.estimari; v_ant public.declaratii; v_id uuid;
begin
  select * into v from public.estimari where id = p_estimare;
  if not found or not public.gestioneaza(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.stare = 'in_aprobare' then raise exception 'Scăderea față de anul anterior așteaptă aprobare.'; end if;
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

-- După depunere: cantitățile declarate se consideră predate operatorului UAT, lunar (precizarea lui Cristi).
create or replace function public.genereaza_predari_declarate(p_declaratie uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_d public.declaratii; v_e public.estimari; v_p public.puncte_lucru; v_colector uuid; v_luna int; v_n int := 0;
  v_kg numeric; v_data date;
begin
  select * into v_d from public.declaratii where id = p_declaratie;
  if not found or not public.gestioneaza(v_d.firma_id) then raise exception 'Fără acces.'; end if;
  if v_d.stare <> 'depusa' then raise exception 'Marchează întâi declarația ca depusă.'; end if;
  select * into v_e from public.estimari where id = v_d.estimare_id;
  select * into v_p from public.puncte_lucru where id = v_d.punct_lucru_id;
  select ct.colector_id into v_colector from public.contracte ct
    where ct.firma_id = v_d.firma_id and ct.tip = 'operator_uat' and ct.colector_id is not null
      and (ct.punct_lucru_id is null or ct.punct_lucru_id = v_p.id)
    order by ct.data desc limit 1;
  if v_colector is null then select u.operator_colector_id into v_colector from public.uat u where u.id = v_p.uat_id; end if;
  if v_colector is null then raise exception 'Nu știu operatorul UAT: adaugă contractul cu operatorul.'; end if;

  -- O declarație nouă (rectificativă) înlocuiește lunile încă neconfirmate ale celei vechi.
  delete from public.predari pr using public.declaratii d
    where pr.declaratie_id = d.id and d.punct_lucru_id = v_d.punct_lucru_id and d.an = v_d.an
      and d.id <> v_d.id and pr.confirmat_la is null;

  v_kg := round(v_e.rezidual_kg / 12, 3);
  for v_luna in 1..12 loop
    v_data := (make_date(v_d.an, v_luna, 1) + interval '1 month - 1 day')::date;
    insert into public.predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, sursa, declaratie_id, introdus_de)
    values (v_d.firma_id, v_d.punct_lucru_id, v_colector, '20 03 01', v_kg, v_data, 'declaratie', v_d.id, auth.uid())
    on conflict do nothing;
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

create or replace function public.confirma_luna(p_punct uuid, p_luna date)
returns int language plpgsql security definer set search_path = '' as $$
declare v_firma uuid; v_n int;
begin
  select firma_id into v_firma from public.puncte_lucru where id = p_punct;
  if v_firma is null or not public.poate_punct(v_firma, p_punct) then raise exception 'Fără acces.'; end if;
  update public.predari set confirmat_la = now()
    where punct_lucru_id = p_punct and sursa = 'declaratie' and date_trunc('month', data) = date_trunc('month', p_luna)
      and confirmat_la is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.trg_decizie_diferenta()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.declaratie_id is not null then
    new.diferenta_fata_de_declaratie := new.suma - (select d.suma from public.declaratii d where d.id = new.declaratie_id and d.firma_id = new.firma_id);
  end if;
  if coalesce(new.diferenta_fata_de_declaratie, 0) <> 0 and coalesce(trim(new.motiv_diferenta), '') = '' then
    raise exception 'Suma din decizie diferă de declarație cu % lei. Scrie motivul.', new.diferenta_fata_de_declaratie;
  end if;
  return new;
end $$;
create trigger diferenta before insert or update on decizii_impunere
  for each row execute function public.trg_decizie_diferenta();

-- ---------------------------------------------------------------------------
-- Evidența lunară HG 856/2002 (Anexa 1), din predări
-- O cântărire reală la operatorul UAT în aceeași lună și pe același cod înlocuiește cantitatea din declarație.
-- ---------------------------------------------------------------------------
create or replace view evidenta_lunara with (security_invoker = true) as
with p as (
  select pr.*, date_trunc('month', pr.data)::date as luna from predari pr
), efectiv as (
  select p.* from p
  where not (p.sursa = 'declaratie' and exists (
    select 1 from p d where d.sursa = 'document' and d.punct_lucru_id = p.punct_lucru_id
      and d.luna = p.luna and d.cod_deseu = p.cod_deseu and d.colector_id = p.colector_id))
)
select firma_id, punct_lucru_id, luna, cod_deseu,
       sum(cantitate_kg) as total_kg,
       sum(cantitate_kg) filter (where destinatie = 'reciclare') as valorificare_kg,
       sum(cantitate_kg) filter (where destinatie = 'rezidual') as eliminare_kg,
       sum(cantitate_kg) filter (where sursa = 'declaratie') as din_declaratie_kg,
       sum(cantitate_kg) filter (where sursa = 'document') as din_documente_kg,
       count(*) as nr_predari,
       count(*) filter (where sursa = 'declaratie' and confirmat_la is null) as neconfirmate
from efectiv
group by firma_id, punct_lucru_id, luna, cod_deseu;

grant select on evidenta_lunara to authenticated;

-- ---------------------------------------------------------------------------
-- Obligații din catalog
-- ---------------------------------------------------------------------------
create or replace function public.genereaza_obligatii(p_firma uuid, p_an int)
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not public.gestioneaza(p_firma) then raise exception 'Fără acces.'; end if;
  insert into public.obligatii (firma_id, tip_obligatie_id, institutie, denumire, termen)
  select p_firma, t.id, t.institutie, t.denumire,
         make_date(p_an + case when t.an_urmator then 1 else 0 end,
                   split_part(t.termen_recurent, '-', 1)::int, split_part(t.termen_recurent, '-', 2)::int)
  from public.tipuri_obligatii t
  where t.termen_recurent is not null and t.conditie = 'toate'
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

grant execute on all functions in schema public to authenticated;
