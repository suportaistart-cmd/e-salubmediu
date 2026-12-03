-- Lista membrilor unei firme (numele colegilor nu sunt vizibile direct în utilizatori).
create or replace function public.membri_firma(p_firma uuid)
returns table (apartenenta_id uuid, utilizator_id uuid, nume text, email text, rol public.rol_firma, puncte_lucru_permise uuid[])
language sql stable security definer set search_path = '' as $$
  select a.id, u.id, u.nume, u.email, a.rol, a.puncte_lucru_permise
  from public.apartenente a join public.utilizatori u on u.id = a.utilizator_id
  where a.firma_id = p_firma and a.revocat_la is null and public.este_membru(p_firma)
  order by a.acordat_la;
$$;
grant execute on function public.membri_firma(uuid) to authenticated;

-- Fișierele stau în bucketul privat „documente”, în dosare pe firma_id, cu aceleași reguli ca tabelele.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('documente', 'documente', false) on conflict (id) do nothing;
    execute $p$create policy documente_citire on storage.objects for select to authenticated
      using (bucket_id = 'documente' and public.este_membru(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy documente_incarcare on storage.objects for insert to authenticated
      with check (bucket_id = 'documente' and public.este_membru(((storage.foldername(name))[1])::uuid)
                  and public.poate_scrie(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;

-- Administratorul platformei validează un colector propus de o firmă: îl leagă de registrul comun,
-- iar contractele și predările firmei trec pe colectorul validat (destinația se recalculează).
create or replace function public.valideaza_colector(p_propus uuid, p_colector uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.colectori_propusi;
begin
  if not public.este_admin_platforma() then raise exception 'Doar administratorul platformei validează colectori.'; end if;
  select * into v from public.colectori_propusi where id = p_propus;
  if not found then raise exception 'Colector propus inexistent.'; end if;
  update public.colectori_propusi set validat_ca = p_colector where id = p_propus;
  update public.contracte set colector_id = p_colector where colector_propus_id = p_propus;
  perform set_config('salub.corectura', 'da', true);
  perform set_config('salub.motiv', 'colector validat de administratorul platformei', true);
  update public.predari set colector_id = p_colector where colector_propus_id = p_propus;
  perform set_config('salub.corectura', '', true);
  perform set_config('salub.motiv', '', true);
end $$;

-- Administratorul platformei vede lista colectorilor propuși (fără alte date ale firmelor).
create policy admin_citire on colectori_propusi for select to authenticated using (public.este_admin_platforma());

-- Obligațiile se generează la crearea firmei.
create or replace function public.trg_obligatii_firma_noua()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.obligatii (firma_id, tip_obligatie_id, institutie, denumire, termen)
  select new.id, t.id, t.institutie, t.denumire,
         make_date(extract(year from now())::int + case when t.an_urmator then 1 else 0 end,
                   split_part(t.termen_recurent, '-', 1)::int, split_part(t.termen_recurent, '-', 2)::int)
  from public.tipuri_obligatii t where t.termen_recurent is not null and t.conditie = 'toate'
  on conflict do nothing;
  return new;
end $$;
create trigger obligatii_firma_noua after insert on firme for each row execute function public.trg_obligatii_firma_noua();
