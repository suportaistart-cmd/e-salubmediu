-- SalubMediu: schema de bază.
-- Convenții: tabele și coloane în română, fără diacritice; fiecare tabel pe firmă are firma_id.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tipuri
-- ---------------------------------------------------------------------------
create type rol_firma as enum ('admin_firma', 'operator', 'consultant');
create type stare_abonament as enum ('proba', 'activ', 'expirat', 'inchis');
create type unitate_tarif as enum ('tona', 'm3');
create type tip_contract as enum ('operator_uat', 'colector_separat');
create type sursa_predare as enum ('document', 'declaratie');
create type destinatie_predare as enum ('rezidual', 'reciclare');
create type tip_declaratie as enum ('initiala', 'rectificativa');
create type stare_declaratie as enum ('ciorna', 'generata', 'depusa');
create type stare_estimare as enum ('valida', 'in_aprobare', 'aprobata');
create type rol_persoana as enum ('reprezentant_legal', 'responsabil_deseuri');
create type institutie as enum ('UAT', 'AFM', 'GNM', 'APM', 'ANPM');

-- ---------------------------------------------------------------------------
-- Acces
-- ---------------------------------------------------------------------------
create table utilizatori (
  id uuid primary key references auth.users (id) on delete cascade,
  nume text,
  email text,
  telefon text,
  este_admin_platforma boolean not null default false,
  creat_la timestamptz not null default now()
);

create table cabinete (
  id uuid primary key default gen_random_uuid(),
  denumire text not null,
  cui text,
  creat_de uuid references utilizatori (id),
  creat_la timestamptz not null default now()
);

create table membri_cabinet (
  cabinet_id uuid not null references cabinete (id) on delete cascade,
  utilizator_id uuid not null references utilizatori (id) on delete cascade,
  rol text not null default 'membru' check (rol in ('admin_cabinet', 'membru')),
  primary key (cabinet_id, utilizator_id)
);

create table firme (
  id uuid primary key default gen_random_uuid(),
  cui text not null unique,
  denumire text not null,
  nr_reg_com text,
  sediu text,
  cabinet_id uuid references cabinete (id),
  stare_abonament stare_abonament not null default 'proba',
  abonament_pana_la date not null default (current_date + 30),
  creat_la timestamptz not null default now()
);

create table apartenente (
  id uuid primary key default gen_random_uuid(),
  utilizator_id uuid not null references utilizatori (id) on delete cascade,
  firma_id uuid not null references firme (id) on delete cascade,
  rol rol_firma not null,
  -- null = toate punctele de lucru; altfel doar cele listate (folosit pentru operatori)
  puncte_lucru_permise uuid[],
  acordat_de uuid references utilizatori (id),
  acordat_la timestamptz not null default now(),
  revocat_la timestamptz
);
create unique index apartenente_activ_uq on apartenente (utilizator_id, firma_id) where revocat_la is null;

create table invitatii (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid references firme (id) on delete cascade,
  cabinet_id uuid references cabinete (id) on delete cascade,
  email text not null,
  rol rol_firma not null,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  expira_la timestamptz not null default (now() + interval '7 days'),
  acceptata_la timestamptz,
  creat_de uuid references utilizatori (id),
  check (firma_id is not null)
);

create table acces_suport (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  acordat_de uuid not null references utilizatori (id),
  acordat_la timestamptz not null default now(),
  expira_la timestamptz not null default (now() + interval '7 days')
);

create table jurnal_acces (
  id bigserial primary key,
  firma_id uuid not null references firme (id) on delete cascade,
  utilizator_id uuid references utilizatori (id),
  actiune text not null,
  la timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Date de referință (comune)
-- ---------------------------------------------------------------------------
create table coduri_deseuri (
  cod text primary key,            -- ex. '20 03 01'
  denumire text not null,
  periculos boolean not null default false,
  capitol text not null
);

create table uat (
  id uuid primary key default gen_random_uuid(),
  siruta text unique,
  denumire text not null,
  judet text not null,
  tip text not null check (tip in ('municipiu', 'oras', 'comuna')),
  adi text,
  zona text,
  operator_salubrizare text
);

create table sabloane_uat (
  id uuid primary key default gen_random_uuid(),
  uat_id uuid not null references uat (id) on delete cascade,
  valabil_de_la date not null,
  valabil_pana_la date,
  hcl_numar text,
  hcl_data date,
  hcl_link text,
  se_aplica_firmelor_cu_contract boolean not null default false,
  unitate_tarif unitate_tarif not null,
  tarif numeric(12, 2) not null,
  multiplicator_fara_contract numeric(6, 2) not null default 1,
  densitate_kg_m3 numeric(8, 2),          -- null = se folosește tabelul densitati
  baza_taxare text not null default 'total' check (baza_taxare in ('total', 'rezidual')),
  declaratie_per text not null default 'punct_lucru' check (declaratie_per in ('punct_lucru', 'firma_uat')),
  periodicitate_declaratie text not null default 'anual' check (periodicitate_declaratie in ('anual', 'lunar')),
  termen_declaratie text,
  canal_depunere text,
  sursa text,
  verificat boolean not null default false
);

create table profiluri_activitate (
  id uuid primary key default gen_random_uuid(),
  cod text not null unique,
  denumire text not null,
  coduri_caen text[] not null default '{}',
  coduri_deseuri_tipice text[] not null default '{}'
);

create table indicatori (
  id uuid primary key default gen_random_uuid(),
  cod text not null unique,
  denumire text not null,
  unitate text not null,
  document_doveditor text not null
);

create table norme (
  id uuid primary key default gen_random_uuid(),
  sablon_uat_id uuid references sabloane_uat (id) on delete cascade,  -- null = SR 13400:2016
  profil_id uuid not null references profiluri_activitate (id),
  indicator_id uuid not null references indicatori (id),
  kg_pe_zi numeric(10, 4) not null check (kg_pe_zi > 0),
  sursa text not null,
  valabil_de_la date not null default '2016-01-01'
);

create table densitati (
  id uuid primary key default gen_random_uuid(),
  fractie text not null unique,
  coduri text[] not null,
  kg_m3 numeric(8, 2) not null,
  interval_surse text,
  surse text
);

create table colectori (
  id uuid primary key default gen_random_uuid(),
  cui text not null unique,
  denumire text not null,
  adresa text,
  este_operator_uat boolean not null default false
);

create table autorizatii_colectori (
  id uuid primary key default gen_random_uuid(),
  colector_id uuid not null references colectori (id) on delete cascade,
  numar text not null,
  emitent text,
  coduri_deseuri text[] not null,
  operatii text[] not null default '{}',   -- ex. {R12, R13, D15}
  valabil_de_la date,
  valabil_pana_la date not null,
  document_link text
);

create table temeiuri_legale (
  id uuid primary key default gen_random_uuid(),
  act text not null,
  articol text not null,
  rezumat text not null,
  link text,
  verificat_la date
);

create table tipuri_obligatii (
  id uuid primary key default gen_random_uuid(),
  cod text not null unique,
  institutie institutie not null,
  denumire text not null,
  conditie text not null default 'toate',  -- 'toate' | 'periculoase' | 'fara_contract' ...
  termen_recurent text,                    -- ex. '03-15' = 15 martie anual
  an_urmator boolean not null default false,  -- termenul cade în anul următor celui raportat
  temei_id uuid references temeiuri_legale (id),
  documente_cerute text[] not null default '{}'
);

-- ---------------------------------------------------------------------------
-- Date pe firmă
-- ---------------------------------------------------------------------------
create table persoane_firma (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  rol rol_persoana not null,
  nume text not null,
  functie text,
  cnp_criptat bytea,
  document_numire_id uuid
);

create table puncte_lucru (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  denumire text not null,
  adresa text not null,
  uat_id uuid not null references uat (id),
  profil_id uuid references profiluri_activitate (id),
  cod_caen text,
  zile_functionare_an int not null default 365 check (zile_functionare_an between 1 and 366),
  sezonier boolean not null default false,
  activ boolean not null default true,
  creat_la timestamptz not null default now()
);

create table documente (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  cale_storage text not null,
  tip text not null,
  denumire text,
  hash text,
  incarcat_de uuid references utilizatori (id) default auth.uid(),
  incarcat_la timestamptz not null default now()
);
alter table persoane_firma add foreign key (document_numire_id) references documente (id);

create table valori_indicatori (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  an int not null,
  indicator_id uuid not null references indicatori (id),
  valoare numeric(12, 2) not null check (valoare >= 0),
  document_id uuid references documente (id),
  introdus_de uuid references utilizatori (id) default auth.uid(),
  introdus_la timestamptz not null default now(),
  unique (punct_lucru_id, an, indicator_id)
);

create table colectori_propusi (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  cui text not null,
  denumire text not null,
  autorizatie_numar text,
  autorizatie_valabila_pana date,
  document_id uuid references documente (id),
  validat_ca uuid references colectori (id),
  creat_la timestamptz not null default now()
);

create table contracte (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid references puncte_lucru (id) on delete cascade,
  colector_id uuid references colectori (id),
  colector_propus_id uuid references colectori_propusi (id),
  tip tip_contract not null,
  -- pentru contract separat: codurile excluse din declarația către UAT
  coduri_deseuri text[] not null default '{}',
  numar text not null,
  data date not null,
  valabil_pana_la date,
  document_id uuid references documente (id),
  check (colector_id is not null or colector_propus_id is not null)
);

create table estimari (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  an int not null,
  sablon_uat_id uuid references sabloane_uat (id),
  sursa_norme text not null,              -- 'HCL' | 'SR 13400:2016'
  total_kg numeric(14, 2) not null,
  rezidual_kg numeric(14, 2) not null,
  reciclat_kg numeric(14, 2) not null,
  densitate_kg_m3 numeric(8, 2) not null,
  cantitate_taxabila numeric(14, 4) not null,  -- în unitatea tarifului
  unitate unitate_tarif not null,
  suma numeric(14, 2) not null,
  detaliu jsonb not null,
  stare stare_estimare not null default 'valida',
  motiv_aprobare text,
  aprobat_de uuid references utilizatori (id),
  aprobat_la timestamptz,
  calculat_la timestamptz not null default now()
);

create table declaratii (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  an int not null,
  tip tip_declaratie not null default 'initiala',
  estimare_id uuid not null references estimari (id),
  suma numeric(14, 2) not null,
  stare stare_declaratie not null default 'ciorna',
  pdf_document_id uuid references documente (id),
  numar_inregistrare text,
  depusa_la date,
  dovada_document_id uuid references documente (id),
  versiune int not null default 1,
  creat_la timestamptz not null default now()
);

create table decizii_impunere (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  declaratie_id uuid references declaratii (id),
  uat_id uuid not null references uat (id),
  numar text not null,
  data date not null,
  perioada text not null,
  suma numeric(14, 2) not null,
  scadente jsonb not null default '[]',   -- [{"data":"2027-03-31","suma":500}]
  document_id uuid references documente (id),
  diferenta_fata_de_declaratie numeric(14, 2),
  motiv_diferenta text
);

create table plati (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  decizie_id uuid not null references decizii_impunere (id) on delete cascade,
  data date not null,
  suma numeric(14, 2) not null check (suma > 0),
  document_id uuid references documente (id)
);

create table predari (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  colector_id uuid references colectori (id),
  colector_propus_id uuid references colectori_propusi (id),
  contract_id uuid references contracte (id),
  cod_deseu text not null references coduri_deseuri (cod),
  cantitate_kg numeric(14, 3) not null check (cantitate_kg > 0),
  -- dacă firma a dat volumul, păstrăm cum s-a calculat greutatea
  volum_litri numeric(12, 2),
  densitate_kg_m3 numeric(8, 2),
  data date not null,
  sursa sursa_predare not null default 'document',
  tip_document text,
  numar_document text,
  document_id uuid references documente (id),
  declaratie_id uuid references declaratii (id),
  confirmat_la timestamptz,
  destinatie destinatie_predare not null default 'rezidual',
  operatie text,
  avertisment text,
  anexa3_numar int,
  introdus_de uuid references utilizatori (id) default auth.uid(),
  introdus_la timestamptz not null default now(),
  check (colector_id is not null or colector_propus_id is not null),
  check (sursa <> 'document' or (tip_document is not null and numar_document is not null)),
  check (sursa <> 'declaratie' or declaratie_id is not null)
);
-- Același document de predare nu intră de două ori, nici la firme diferite.
create unique index predari_document_unic on predari (colector_id, lower(tip_document), lower(numar_document), cod_deseu)
  where sursa = 'document' and colector_id is not null;
-- O singură predare generată din declarație pe punct, cod și lună.
create unique index predari_declaratie_unic on predari (declaratie_id, cod_deseu, date_trunc('month', data::timestamp))
  where sursa = 'declaratie';

create table luni_inchise (
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  luna date not null check (luna = date_trunc('month', luna)::date),
  inchisa_de uuid references utilizatori (id) default auth.uid(),
  inchisa_la timestamptz not null default now(),
  primary key (punct_lucru_id, luna)
);

create table obligatii (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid references puncte_lucru (id) on delete cascade,
  tip_obligatie_id uuid references tipuri_obligatii (id),
  institutie institutie not null,
  denumire text not null,
  termen date not null,
  stare text not null default 'de_facut' check (stare in ('de_facut', 'facut')),
  facut_la timestamptz,
  unique (firma_id, punct_lucru_id, tip_obligatie_id, termen)
);

create table dosare (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  institutie institutie not null,
  an int not null,
  generat_la timestamptz not null default now(),
  generat_de uuid references utilizatori (id) default auth.uid(),
  pdf_document_id uuid references documente (id),
  documente_incluse uuid[] not null default '{}'
);

create table jurnal_modificari (
  id bigserial primary key,
  firma_id uuid not null references firme (id) on delete cascade,
  tabel text not null,
  rand_id uuid not null,
  utilizator_id uuid,
  operatie text not null,
  valoare_veche jsonb,
  valoare_noua jsonb,
  motiv text,
  la timestamptz not null default now()
);

create index on apartenente (firma_id);
create index on puncte_lucru (firma_id);
create index on predari (firma_id, punct_lucru_id, data);
create index on valori_indicatori (punct_lucru_id, an);
create index on estimari (punct_lucru_id, an);
create index on jurnal_modificari (firma_id, tabel, rand_id);
