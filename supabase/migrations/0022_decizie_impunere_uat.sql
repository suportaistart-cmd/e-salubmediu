-- Decizia de impunere (Cristi, 16.12.2026): „declarația depusă de societate la UAT poate fi impusă diferit față de ea,
-- după regulile lor”. UAT-ul certifică: platforma nu judecă decizia, doar o înregistrează.
--   - motivul diferenței nu mai e obligatoriu;
--   - firma poate trece cantitățile impuse pe fracții (m³ pe an, ca pe formularul UAT), opțional.
alter table decizii_impunere
  add column reziduale_mc numeric(12, 3) check (reziduale_mc >= 0),
  add column reciclabile_mc numeric(12, 3) check (reciclabile_mc >= 0),
  add column biodegradabile_mc numeric(12, 3) check (biodegradabile_mc >= 0);

create or replace function public.trg_decizie_diferenta()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.declaratie_id is not null then
    new.diferenta_fata_de_declaratie := new.suma - (select d.suma from public.declaratii d where d.id = new.declaratie_id and d.firma_id = new.firma_id);
  end if;
  return new;
end $$;

-- Cristi (16.12.2026): „după aprobare, cea inițială nu mai are nicio valoare”. Decizia UAT înlocuiește valorile
-- declarației peste tot (suma, lunile pe fracții, registrul, comparația cu tomberoanele, baza rectificativelor);
-- valorile depuse de firmă rămân doar în arhivă (suma_depusa, luni_depusa).
--   lei pe lună × (suma din decizie / suma depusă); kg pe lună × (kg impuse / kg declarate), dacă decizia are cantități.
alter table declaratii add column suma_depusa numeric(14, 2), add column luni_depusa jsonb;

create or replace function public.trg_decizie_diferenta()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.declaratie_id is not null then
    new.diferenta_fata_de_declaratie := new.suma - (select coalesce(d.suma_depusa, d.suma) from public.declaratii d
                                                    where d.id = new.declaratie_id and d.firma_id = new.firma_id);
  end if;
  return new;
end $$;

create or replace function public.trg_decizie_cantitati()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_d public.declaratii; v_p public.puncte_lucru; v_s public.sabloane_uat; v_cat text; v_mc numeric; v_dens numeric;
  v_decl numeric; v_fk numeric; v_fl numeric; v_cod text; v_luni jsonb := '{}'; v_camp text; v_arr jsonb; v_k int;
  v_baza jsonb; v_suma0 numeric;
begin
  if new.declaratie_id is null then return null; end if;
  select * into v_d from public.declaratii where id = new.declaratie_id for update;
  -- doar ultima decizie a declarației contează
  if exists (select 1 from public.decizii_impunere z where z.declaratie_id = v_d.id and z.id <> new.id and z.data > new.data) then
    return null;
  end if;
  select * into v_p from public.puncte_lucru where id = v_d.punct_lucru_id;
  v_s := public.sablon_valabil(v_p.uat_id, v_d.an);
  v_baza := coalesce(v_d.luni_depusa, v_d.luni, '{}');
  v_suma0 := coalesce(v_d.suma_depusa, v_d.suma);
  v_fl := case when coalesce(v_suma0, 0) > 0 then new.suma / v_suma0 else 1 end;
  for v_cat in select k from jsonb_object_keys(v_baza) k loop
    v_mc := case v_cat when 'reziduale' then new.reziduale_mc when 'reciclabile' then new.reciclabile_mc
                       when 'biodegradabile' then new.biodegradabile_mc end;
    v_fk := 1;
    if v_mc is not null then
      v_cod := case v_cat when 'reciclabile' then '15 01 06' when 'biodegradabile' then '20 01 08' else '20 03 01' end;
      v_dens := null;
      select tc.densitate_kg_m3 into v_dens from public.tarife_categorii tc
        where tc.sablon_uat_id = v_s.id and tc.categorie::text = v_cat;
      v_dens := coalesce(v_dens, public.densitate_cod(v_cod), 350);
      v_decl := public.total_luni(v_baza, v_cat, 'kg');
      if coalesce(v_decl, 0) > 0 then v_fk := v_mc * v_dens / v_decl; end if;
    end if;
    foreach v_camp in array array['kg', 'registru', 'lei'] loop
      v_arr := '[]';
      for v_k in 0..11 loop
        v_arr := v_arr || to_jsonb(round(coalesce((v_baza -> v_cat -> v_camp ->> v_k)::numeric, 0)
                                         * case v_camp when 'lei' then v_fl else v_fk end, 4));
      end loop;
      v_luni := jsonb_set(v_luni, array[v_cat], coalesce(v_luni -> v_cat, '{}') || jsonb_build_object(v_camp, v_arr));
    end loop;
  end loop;
  update public.declaratii set suma_depusa = v_suma0, luni_depusa = v_baza, suma = new.suma, luni = v_luni where id = v_d.id;

  -- registrul: predările considerate din declarație (neconfirmate de operator) primesc valorile aprobate;
  -- și în lunile închise: e o corectură, cu motivul în jurnal
  perform set_config('salub.corectura', 'da', true);
  perform set_config('salub.motiv', 'Decizia de impunere nr. ' || new.numar || ' din ' || new.data, true);
  for v_cat in select k from jsonb_object_keys(v_luni) k loop
    v_cod := case v_cat when 'reciclabile' then '15 01 06' when 'biodegradabile' then '20 01 08' else '20 03 01' end;
    update public.predari pr
      set cantitate_kg = round((v_luni -> v_cat -> 'registru' ->> (extract(month from pr.data)::int - 1))::numeric, 3)
    where pr.declaratie_id = v_d.id and pr.cod_deseu = v_cod and pr.sursa = 'declaratie' and pr.confirmat_la is null
      and (v_luni -> v_cat -> 'registru' ->> (extract(month from pr.data)::int - 1))::numeric > 0;
  end loop;
  perform set_config('salub.corectura', '', true);
  perform set_config('salub.motiv', '', true);
  return null;
end $$;
create trigger cantitati after insert or update of suma, data, reziduale_mc, reciclabile_mc, biodegradabile_mc on decizii_impunere
  for each row execute function public.trg_decizie_cantitati();
