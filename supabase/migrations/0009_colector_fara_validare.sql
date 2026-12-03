-- Colectorii adăugați de firme intră direct în registru, fără validare manuală.
-- Firma încarcă autorizația de mediu; platforma verifică singură valabilitatea și codurile
-- (autorizatie_valabila): fără autorizație valabilă pe cod, predarea rămâne „rezidual”.
create or replace function public.adauga_colector(
  p_firma uuid, p_cui text, p_denumire text, p_aut_numar text, p_aut_valabil date,
  p_coduri text[], p_document uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_cui text := upper(regexp_replace(coalesce(p_cui, ''), '^\s*RO|\s', '', 'gi')); v_id uuid;
begin
  if not public.gestioneaza(p_firma) or not public.poate_scrie(p_firma) then
    raise exception 'Nu ai drept să adaugi colectori pentru această firmă.';
  end if;
  if v_cui !~ '^[0-9]{2,10}$' then raise exception 'CUI invalid: %', p_cui; end if;
  if coalesce(trim(p_denumire), '') = '' then raise exception 'Scrie denumirea colectorului.'; end if;
  insert into public.colectori (cui, denumire) values (v_cui, trim(p_denumire))
  on conflict (cui) do update set cui = excluded.cui
  returning id into v_id;
  if coalesce(trim(p_aut_numar), '') <> '' and p_aut_valabil is not null
     and not exists (select 1 from public.autorizatii_colectori a where a.colector_id = v_id and a.numar = trim(p_aut_numar)) then
    insert into public.autorizatii_colectori (colector_id, numar, emitent, coduri_deseuri, valabil_pana_la, document_link)
    values (v_id, trim(p_aut_numar), 'APM', coalesce(p_coduri, '{}'), p_aut_valabil,
            case when p_document is null then null else 'document:' || p_document end);
  end if;
  return v_id;
end $$;
grant execute on function public.adauga_colector(uuid, text, text, text, date, text[], uuid) to authenticated;

-- Colectorii propuși rămași se mută în registru.
insert into colectori (cui, denumire)
select distinct on (upper(regexp_replace(p.cui, '^\s*RO|\s', '', 'gi'))) upper(regexp_replace(p.cui, '^\s*RO|\s', '', 'gi')), p.denumire
from colectori_propusi p where p.validat_ca is null
on conflict (cui) do nothing;
update colectori_propusi p set validat_ca = c.id from colectori c
where p.validat_ca is null and c.cui = upper(regexp_replace(p.cui, '^\s*RO|\s', '', 'gi'));
update contracte k set colector_id = p.validat_ca from colectori_propusi p where k.colector_propus_id = p.id and k.colector_id is null;
