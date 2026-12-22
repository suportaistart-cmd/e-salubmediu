-- Dovada predării în dosarul de control (Cristi, 22.12.2026): „în primul rând dovada că predă deșeurile”.
-- Firma poate adăuga mai târziu copia documentului la o predare deja înregistrată, inclusiv într-o lună închisă.
-- Restul funcției e neschimbat față de 0003.
create or replace function public.trg_predari_verificare()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_aut public.autorizatii_colectori; v_corectura boolean := coalesce(current_setting('salub.corectura', true), '') = 'da';
begin
  -- Confirmarea lunară a predărilor din declarație e permisă oricând.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'confirmat_la') = (to_jsonb(old) - 'confirmat_la') then return new; end if;
  if tg_op in ('INSERT', 'UPDATE') and new.document_id is not null
     and not exists (select 1 from public.documente d where d.id = new.document_id and d.firma_id = new.firma_id) then
    raise exception 'Documentul nu aparține firmei.';
  end if;
  -- Copia documentului se poate adăuga oricând, și în lunile închise: nu schimbă nicio cantitate.
  if tg_op = 'UPDATE' and old.document_id is null and new.document_id is not null
     and (to_jsonb(new) - 'document_id') = (to_jsonb(old) - 'document_id') then return new; end if;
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
