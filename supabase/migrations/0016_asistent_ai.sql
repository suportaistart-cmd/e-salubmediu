-- Modulul opțional „Asistent AI”: firma își pune propria cheie de la un serviciu AI
-- (Anthropic, Google sau OpenAI) și plătește direct consumul. Fără modul, totul rămâne manual.
-- Cheia se păstrează criptată (AES-256-GCM) cu o cheie a platformei care există doar pe server;
-- în baza de date nu ajunge niciodată în clar și nu se mai afișează după salvare.
create table chei_ai (
  firma_id uuid primary key references firme (id) on delete cascade,
  furnizor text not null check (furnizor in ('anthropic', 'google', 'openai')),
  model text,
  -- doar OpenAI: proiect cu rezidența datelor în Europa (eu.api.openai.com), pentru organizațiile eligibile
  regiune_ue boolean not null default false,
  cheie_criptata text not null,
  ultimele4 text not null,
  activ boolean not null default true,
  verificata_la timestamptz,
  setata_de uuid references utilizatori (id) default auth.uid(),
  setata_la timestamptz not null default now()
);

-- Fiecare cerere către AI se notează, ca să existe o limită zilnică pe firmă.
create table utilizari_ai (
  id bigint generated always as identity primary key,
  firma_id uuid not null references firme (id) on delete cascade,
  tip text not null check (tip in ('citire_document', 'asistent', 'test')),
  utilizator_id uuid references utilizatori (id) default auth.uid(),
  la timestamptz not null default now()
);
create index utilizari_ai_firma_la on utilizari_ai (firma_id, la);

alter table chei_ai enable row level security;
alter table chei_ai force row level security;
alter table utilizari_ai enable row level security;
alter table utilizari_ai force row level security;

-- Membrii firmei folosesc modulul (serverul citește cheia criptată în numele lor);
-- doar cine gestionează firma pune, schimbă sau șterge cheia.
create policy citire on chei_ai for select to authenticated using (public.este_membru(firma_id));
create policy scriere on chei_ai for all to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));

create policy citire on utilizari_ai for select to authenticated using (public.este_membru(firma_id));
create policy inserare on utilizari_ai for insert to authenticated
  with check (public.este_membru(firma_id) and utilizator_id = auth.uid());

grant select, insert, update, delete on chei_ai to authenticated;
grant select, insert on utilizari_ai to authenticated;

-- Câte cereri a făcut firma în ultimele 24 de ore.
create or replace function public.utilizari_ai_azi(p_firma uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when public.este_membru(p_firma)
    then (select count(*)::int from public.utilizari_ai u where u.firma_id = p_firma and u.la > now() - interval '24 hours')
    else 0 end;
$$;
grant execute on function public.utilizari_ai_azi(uuid) to authenticated;
