-- Module pe care firma le activează singură, după activitatea ei, pentru obligațiile din lege sau de la UAT
-- care nu privesc orice firmă. DDD e activ implicit: privește orice persoană juridică ce deține spații.
--   ddd                Regulamentul-cadru ANRSC (Ord. 82/2015), art. 105, 106, 109
--   periculoase        OUG 92/2021 art. 8 alin. (4), art. 48 alin. (2); HG 1061/2008 art. 4–15, Anexele 1 și 2
--   uleiuri            OUG 92/2021 art. 49 alin. (9): raport anual la APM până la 30 aprilie
--   risipa             Legea 217/2016 (modif. Legea 49/2024): plan și raport anual, până la 31 martie
--   autorizatie_mediu  OUG 195/2005, Ord. 1150/2020 (viza anuală); OUG 92/2021 art. 23 alin. (4)–(5)

-- ANPM a devenit ANMAP (HG 311/2025; în OUG 92/2021 prin Legea 26/2026, de la 11.07.2026).
alter type institutie rename value 'ANPM' to 'ANMAP';
update temeiuri_legale set rezumat = replace(rezumat, 'sistemul ANPM', 'sistemul ANMAP (fosta ANPM)') where rezumat like '%sistemul ANPM%';
update tipuri_obligatii set denumire = replace(denumire, 'sistemul ANPM', 'sistemul ANMAP') where denumire like '%sistemul ANPM%';

-- ---------------------------------------------------------------------------
-- Activarea modulelor
-- ---------------------------------------------------------------------------
create table module_firma (
  firma_id uuid not null references firme (id) on delete cascade,
  modul text not null check (modul in ('ddd', 'periculoase', 'uleiuri', 'risipa', 'autorizatie_mediu')),
  activ boolean not null,
  modificat_la timestamptz not null default now(),
  primary key (firma_id, modul)
);

create or replace function public.modul_activ(p_firma uuid, p_modul text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select m.activ from public.module_firma m where m.firma_id = p_firma and m.modul = p_modul),
                  p_modul = 'ddd');
$$;

-- Profil alimentar al punctului de lucru: schimbă frecvența DDD (art. 105 alin. (2) lit. b), art. 106 lit. b)).
alter table puncte_lucru add column profil_alimentar boolean not null default false;

-- Documentul trebuie să fie al aceleiași firme (verificare comună).
create or replace function public.document_al_firmei(p_document uuid, p_firma uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_document is null or exists (select 1 from public.documente d where d.id = p_document and d.firma_id = p_firma);
$$;

-- ---------------------------------------------------------------------------
-- 1. Dezinsecție, deratizare, dezinfecție
-- Orice operator licențiat ANRSC (decizia lui Cristi, 12.12.2026). Dovada: procesul-verbal de lucrări.
-- ---------------------------------------------------------------------------
create table lucrari_ddd (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  data date not null,
  operatii text[] not null check (cardinality(operatii) > 0 and operatii <@ array['dezinsectie', 'deratizare', 'dezinfectie']),
  operator_denumire text not null,
  operator_cui text not null,
  licenta_anrsc text not null,
  licenta_valabila_pana date not null,
  numar_proces_verbal text not null,
  document_id uuid not null references documente (id),
  introdus_la timestamptz not null default now()
);
create unique index lucrari_ddd_pv_unic on lucrari_ddd (firma_id, lower(operator_cui), lower(numar_proces_verbal));

create or replace function public.trg_lucrari_ddd()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
    raise exception 'Punctul de lucru nu aparține firmei.';
  end if;
  if not public.document_al_firmei(new.document_id, new.firma_id) then raise exception 'Documentul nu aparține firmei.'; end if;
  if new.data > current_date then raise exception 'Data lucrării nu poate fi în viitor.'; end if;
  if new.licenta_valabila_pana < new.data then
    raise exception 'Licența ANRSC a operatorului nu era valabilă la data lucrării.';
  end if;
  return new;
end $$;
create trigger verificare before insert or update on lucrari_ddd for each row execute function public.trg_lucrari_ddd();

-- Următoarea lucrare, pe punct și operație: dezinsecție trimestrial (lunar la profil alimentar),
-- deratizare o dată pe semestru (trimestrial la profil alimentar). Dezinfecția se face doar la cerere (art. 107).
create or replace view ddd_scadente with (security_invoker = true) as
select p.firma_id, p.id as punct_lucru_id, p.denumire, p.profil_alimentar, o.operatie,
       o.luni_interval, u.ultima,
       case when u.ultima is null then null else (u.ultima + make_interval(months => o.luni_interval))::date end as urmatoarea
from puncte_lucru p
cross join lateral (values
  ('dezinsectie', case when p.profil_alimentar then 1 else 3 end),
  ('deratizare', case when p.profil_alimentar then 3 else 6 end)) o(operatie, luni_interval)
left join lateral (
  select max(l.data) as ultima from lucrari_ddd l where l.punct_lucru_id = p.id and o.operatie = any (l.operatii)) u on true
where p.activ;
grant select on ddd_scadente to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Deșeuri periculoase
-- ---------------------------------------------------------------------------
-- Caracterizarea deșeului periculos (buletinul de analiză), pe punct și cod.
create table caracterizari_deseuri (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  cod_deseu text not null references coduri_deseuri (cod),
  data_analiza date not null,
  laborator text not null,
  numar_buletin text not null,
  proprietati_hp text,
  document_id uuid not null references documente (id),
  introdus_la timestamptz not null default now()
);

-- Aprobarea transportului (Anexa 1 la HG 1061/2008), emisă de APM; peste 1 t/an din aceeași categorie.
-- Valabilă pentru un transport sau pentru mai multe, cel mult 2 ani (art. 5).
create table aprobari_transport (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  colector_id uuid references colectori (id),
  destinatar text not null,
  coduri_deseuri text[] not null check (cardinality(coduri_deseuri) > 0),
  numar text not null,
  data_emiterii date not null,
  valabil_pana_la date not null,
  document_id uuid not null references documente (id),
  introdus_la timestamptz not null default now(),
  check (valabil_pana_la >= data_emiterii and valabil_pana_la <= data_emiterii + interval '2 years')
);

create or replace function public.trg_periculoase()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_coduri text[];
begin
  if tg_table_name = 'caracterizari_deseuri' then
    if not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
      raise exception 'Punctul de lucru nu aparține firmei.';
    end if;
    v_coduri := array[new.cod_deseu];
    if new.data_analiza > current_date then raise exception 'Data analizei nu poate fi în viitor.'; end if;
  else
    v_coduri := new.coduri_deseuri;
  end if;
  if exists (select 1 from unnest(v_coduri) c where not exists (
       select 1 from public.coduri_deseuri d where d.cod = c and d.periculos)) then
    raise exception 'Doar codurile de deșeuri periculoase (cu *) intră aici.';
  end if;
  if not public.document_al_firmei(new.document_id, new.firma_id) then raise exception 'Documentul nu aparține firmei.'; end if;
  return new;
end $$;
create trigger verificare before insert or update on caracterizari_deseuri for each row execute function public.trg_periculoase();
create trigger verificare before insert or update on aprobari_transport for each row execute function public.trg_periculoase();

-- Formularul de expediție/transport (Anexa 2 la HG 1061/2008): număr pe firmă și an, la predările de deșeuri periculoase.
alter table predari add column expeditie_numar int;
create or replace function public.trg_predari_expeditie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.sursa = 'document' and exists (select 1 from public.coduri_deseuri d where d.cod = new.cod_deseu and d.periculos) then
    new.expeditie_numar := coalesce((select max(p.expeditie_numar) from public.predari p
                                     where p.firma_id = new.firma_id and extract(year from p.data) = extract(year from new.data)), 0) + 1;
  end if;
  return new;
end $$;
create trigger expeditie before insert on predari for each row execute function public.trg_predari_expeditie();

-- Situația pe an și cod periculos: cantitatea, caracterizarea, categoria (sub/peste 1 t/an) și predările fără aprobare.
create or replace view periculoase_an with (security_invoker = true) as
with t as (
  select p.firma_id, extract(year from p.data)::int as an, p.cod_deseu, sum(p.cantitate_kg) as total_kg, count(*) as predari
  from predari p join coduri_deseuri d on d.cod = p.cod_deseu and d.periculos
  where p.sursa = 'document'
  group by 1, 2, 3
)
select t.*, t.total_kg > 1000 as peste_1t,
       exists (select 1 from caracterizari_deseuri c where c.firma_id = t.firma_id and c.cod_deseu = t.cod_deseu) as caracterizat,
       (select count(*) from predari p
         where p.firma_id = t.firma_id and p.cod_deseu = t.cod_deseu and p.sursa = 'document'
           and extract(year from p.data)::int = t.an
           and not exists (select 1 from aprobari_transport a where a.firma_id = p.firma_id and p.cod_deseu = any (a.coduri_deseuri)
                             and p.data between a.data_emiterii and a.valabil_pana_la)) as fara_aprobare
from t;
grant select on periculoase_an to authenticated;

-- ---------------------------------------------------------------------------
-- 3–6. Dovezile anuale: raportul uleiurilor uzate, planul și raportul de risipă alimentară, viza autorizației de mediu
-- ---------------------------------------------------------------------------
create table documente_anuale (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  tip text not null check (tip in ('raport_uleiuri', 'plan_risipa', 'raport_risipa', 'viza_mediu')),
  an int not null check (an between 2020 and 2100),
  depus_la date not null,
  numar_inregistrare text,
  document_id uuid not null references documente (id),
  introdus_la timestamptz not null default now(),
  unique (firma_id, tip, an)
);

-- Autorizația de mediu (doar activitățile care o cer).
create table autorizatii_mediu (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid references puncte_lucru (id) on delete cascade,
  numar text not null,
  data_emiterii date not null,
  emitent text not null,
  document_id uuid not null references documente (id),
  introdus_la timestamptz not null default now()
);

-- Persoana desemnată pentru gestiunea deșeurilor trebuie instruită (OUG 92/2021 art. 23 alin. (5)).
alter table persoane_firma add column certificat_document_id uuid references documente (id),
  add column certificat_valabil_pana date;

create or replace function public.trg_document_firma()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.document_al_firmei(new.document_id, new.firma_id) then raise exception 'Documentul nu aparține firmei.'; end if;
  if tg_table_name = 'documente_anuale' then
    if new.depus_la > current_date then raise exception 'Data depunerii nu poate fi în viitor.'; end if;
  end if;
  if tg_table_name = 'autorizatii_mediu' then
    if new.punct_lucru_id is not null
       and not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
      raise exception 'Punctul de lucru nu aparține firmei.';
    end if;
  end if;
  return new;
end $$;
create trigger verificare before insert or update on documente_anuale for each row execute function public.trg_document_firma();
create trigger verificare before insert or update on autorizatii_mediu for each row execute function public.trg_document_firma();

create or replace function public.trg_persoana_certificat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.certificat_document_id is not null and not exists (
       select 1 from public.documente d where d.id = new.certificat_document_id and d.firma_id = new.firma_id) then
    raise exception 'Documentul nu aparține firmei.';
  end if;
  return new;
end $$;
create trigger certificat before insert or update on persoane_firma for each row execute function public.trg_persoana_certificat();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['module_firma', 'lucrari_ddd', 'caracterizari_deseuri', 'aprobari_transport', 'documente_anuale', 'autorizatii_mediu']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
  -- gestionate de admin_firma/consultant, citite de toți membrii
  foreach t in array array['module_firma', 'aprobari_transport', 'documente_anuale', 'autorizatii_mediu']
  loop
    execute format('create policy citire on public.%I for select to authenticated using (public.este_membru(firma_id))', t);
    execute format('create policy scriere on public.%I for all to authenticated
                    using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
                    with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))', t);
  end loop;
  -- pe punct de lucru: și operatorii punctului încarcă procesul-verbal sau buletinul
  foreach t in array array['lucrari_ddd', 'caracterizari_deseuri']
  loop
    execute format('create policy citire on public.%I for select to authenticated using (public.poate_punct(firma_id, punct_lucru_id))', t);
    execute format('create policy inserare on public.%I for insert to authenticated
                    with check (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id))', t);
    execute format('create policy stergere on public.%I for delete to authenticated
                    using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))', t);
  end loop;
end $$;
grant select, insert, update, delete on module_firma, lucrari_ddd, caracterizari_deseuri, aprobari_transport,
  documente_anuale, autorizatii_mediu to authenticated;
grant execute on all functions in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- Temeiuri (pentru dosarul de control și ghid)
-- ---------------------------------------------------------------------------
insert into temeiuri_legale (act, articol, rezumat, link, verificat_la) values
('Ord. ANRSC 82/2015 (Regulament-cadru salubrizare)', 'art. 109 alin. (1)–(2)', 'Persoanele juridice care dețin spații asigură periodic dezinsecția și deratizarea, cu operator licențiat ANRSC.', 'https://legeaz.net/monitorul-oficial-195-2015/ordinul-anrsc-82-2015/anexa-regulament-cadru', '2026-12-12'),
('Ord. ANRSC 82/2015 (Regulament-cadru salubrizare)', 'art. 105 alin. (2), art. 106', 'Dezinsecție trimestrial (lunar la profil alimentar); deratizare cel puțin o dată pe semestru (trimestrial la profil alimentar).', 'https://legeaz.net/monitorul-oficial-195-2015/ordinul-anrsc-82-2015/anexa-regulament-cadru', '2026-12-12'),
('OUG 92/2021', 'art. 8 alin. (4), art. 48 alin. (2)', 'Producătorul de deșeuri periculoase efectuează și deține caracterizarea lor (analize de laborator).', 'https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor', '2026-12-12'),
('HG 1061/2008', 'art. 4–15, Anexele 1 și 2', 'Transportul deșeurilor periculoase: aprobare APM peste 1 t/an (Anexa 1, valabilă cel mult 2 ani) și formular de expediție (Anexa 2).', 'https://www.rubinian.com/hg-1061-2008-transportul-deseurilor-periculoase-si-nepericuloase', '2026-12-12'),
('OUG 92/2021', 'art. 49 alin. (9)', 'Producătorii și deținătorii de uleiuri uzate raportează anual la APM, până la 30 aprilie.', null, '2026-12-12'),
('Legea 217/2016 (modif. Legea 49/2024)', 'plan și raport anual', 'Operatorii din lanțul agroalimentar încarcă planul de reducere a risipei și raportul pe risipaalimentara.madr.ro până la 31 martie. Neverificat la sursă.', null, null),
('Ord. 1150/2020', 'art. 5 alin. (1), (4)', 'Viza anuală a autorizației de mediu: cererea se depune cu 90–60 de zile înainte de ziua și luna emiterii.', 'https://www.rubinian.com/ordinul-1150-2020-procedura-vizei-anuale-a-autorizatiei-de-mediu', '2026-12-12'),
('OUG 92/2021', 'art. 23 alin. (4)–(5)', 'Titularul unei activități cu autorizație de mediu desemnează o persoană pentru gestiunea deșeurilor, instruită.', 'https://www.rubinian.com/oug-92-2021-privind-regimul-deseurilor', '2026-12-12');
