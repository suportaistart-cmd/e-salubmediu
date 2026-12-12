-- Evidența gestiunii deșeurilor completă: OUG 92/2021 art. 48 alin. (1) (cod, cantitate în tone, natură și origine,
-- destinație, frecvența colectării, mijlocul de transport, metoda de tratare) și HG 856/2002 Anexa 1
-- (cap. 1 generare, cap. 2 stocare provizorie / tratare / transport, cap. 3 valorificare, cap. 4 eliminare).

-- Mijlocul de transport, la fiecare predare (legenda HG 856/2002 Anexa 1, cap. 2):
-- AS autospeciale, AN auto nespecial, H transport hidraulic, CF cale ferată, A altele.
-- Implicit AS: colectorul autorizat ridică deșeul cu autospeciala.
alter table predari add column mijloc_transport text not null default 'AS'
  check (mijloc_transport in ('AS', 'AN', 'H', 'CF', 'A'));

-- Stocarea provizorie la punctul de lucru, pe cod (se setează o dată; legenda HG 856/2002 Anexa 1, cap. 2):
-- RM recipient metalic, RP recipient de plastic, BZ bazin decantor, CT container transportabil, CF container fix,
-- S saci, PD platformă de deshidratare, VN vrac neacoperit, VA vrac în incintă acoperită, RL recipient din lemn, A altele.
create table stocare_deseuri (
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  cod_deseu text not null references coduri_deseuri (cod),
  tip_stocare text not null default 'CT' check (tip_stocare in ('RM', 'RP', 'BZ', 'CT', 'CF', 'S', 'PD', 'VN', 'VA', 'RL', 'A')),
  stare_fizica text not null default 'solidă' check (stare_fizica in ('solidă', 'lichidă', 'semisolidă', 'gazoasă')),
  actualizat_la timestamptz not null default now(),
  primary key (punct_lucru_id, cod_deseu)
);

create or replace function public.trg_stocare_punct()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.puncte_lucru p where p.id = new.punct_lucru_id and p.firma_id = new.firma_id) then
    raise exception 'Punctul de lucru nu aparține firmei.';
  end if;
  new.actualizat_la := now();
  return new;
end $$;
create trigger verificare before insert or update on stocare_deseuri
  for each row execute function public.trg_stocare_punct();

alter table stocare_deseuri enable row level security;
alter table stocare_deseuri force row level security;
create policy citire on stocare_deseuri for select to authenticated using (public.poate_punct(firma_id, punct_lucru_id));
create policy inserare on stocare_deseuri for insert to authenticated
  with check (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id));
create policy editare on stocare_deseuri for update to authenticated
  using (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id))
  with check (public.poate_punct(firma_id, punct_lucru_id) and public.poate_scrie(firma_id));
grant select, insert, update on stocare_deseuri to authenticated;

-- Predările care intră în evidență: o cântărire reală la operatorul UAT în aceeași lună și pe același cod
-- înlocuiește cantitatea din declarație (aceeași regulă ca până acum, scoasă într-un view comun).
create or replace view predari_efective with (security_invoker = true) as
with p as (
  select pr.*, date_trunc('month', pr.data)::date as luna from predari pr
)
select p.* from p
where not (p.sursa = 'declaratie' and exists (
  select 1 from p d where d.sursa = 'document' and d.punct_lucru_id = p.punct_lucru_id
    and d.luna = p.luna and d.cod_deseu = p.cod_deseu and d.colector_id = p.colector_id));
grant select on predari_efective to authenticated;

create or replace view evidenta_lunara with (security_invoker = true) as
select firma_id, punct_lucru_id, luna, cod_deseu,
       sum(cantitate_kg) as total_kg,
       sum(cantitate_kg) filter (where destinatie = 'reciclare') as valorificare_kg,
       sum(cantitate_kg) filter (where destinatie = 'rezidual') as eliminare_kg,
       sum(cantitate_kg) filter (where sursa = 'declaratie') as din_declaratie_kg,
       sum(cantitate_kg) filter (where sursa = 'document') as din_documente_kg,
       count(*) as nr_predari,
       count(*) filter (where sursa = 'declaratie' and confirmat_la is null) as neconfirmate
from predari_efective
group by firma_id, punct_lucru_id, luna, cod_deseu;

-- Destinația (legenda HG 856/2002 Anexa 1, cap. 2), din operația R/D a colectorului:
-- R1 → Ve (valorificare energetică), alt R → Vr (valorificare prin agenți autorizați), D10 → I (incinerare),
-- D1/D5/D12 → DO (depozitul de deșeuri), alt D → A; fără operație: reciclare → Vr, rezidual → DO.
create or replace function public.cod_destinatie(p_operatie text, p_destinatie destinatie_predare)
returns text language sql immutable set search_path = '' as $$
  select case
    when upper(p_operatie) = 'R1' then 'Ve'
    when upper(p_operatie) like 'R%' then 'Vr'
    when upper(p_operatie) = 'D10' then 'I'
    when upper(p_operatie) in ('D1', 'D5', 'D12') then 'DO'
    when upper(p_operatie) like 'D%' then 'A'
    when p_destinatie = 'reciclare' then 'Vr'
    else 'DO'
  end;
$$;

-- Evidența pe lună și cod, cu toate coloanele din Anexa 1 și art. 48. Generatorul nu tratează deșeul:
-- tot ce se generează se predă colectorului, deci stocul rămas la sfârșitul lunii e generat − valorificat − eliminat.
create or replace view evidenta_anexa1 with (security_invoker = true) as
select e.firma_id, e.punct_lucru_id, e.luna, e.cod_deseu,
       sum(e.cantitate_kg) as generat_kg,
       coalesce(sum(e.cantitate_kg) filter (where e.destinatie = 'reciclare'), 0) as valorificat_kg,
       coalesce(sum(e.cantitate_kg) filter (where e.destinatie = 'rezidual'), 0) as eliminat_kg,
       sum(e.cantitate_kg) - coalesce(sum(e.cantitate_kg) filter (where e.destinatie in ('reciclare', 'rezidual')), 0) as stoc_kg,
       string_agg(distinct e.operatie, ', ') filter (where e.destinatie = 'reciclare') as operatii_valorificare,
       string_agg(distinct coalesce(c.denumire, cp.denumire), ', ') filter (where e.destinatie = 'reciclare') as operatori_valorificare,
       string_agg(distinct e.operatie, ', ') filter (where e.destinatie = 'rezidual') as operatii_eliminare,
       string_agg(distinct coalesce(c.denumire, cp.denumire), ', ') filter (where e.destinatie = 'rezidual') as operatori_eliminare,
       string_agg(distinct e.mijloc_transport, ', ') as mijloace_transport,
       string_agg(distinct public.cod_destinatie(e.operatie, e.destinatie), ', ') as destinatii,
       count(*) filter (where e.sursa = 'document') as predari_documente,
       count(*) filter (where e.sursa = 'declaratie') as predari_declaratie,
       s.tip_stocare, s.stare_fizica
from predari_efective e
left join colectori c on c.id = e.colector_id
left join colectori_propusi cp on cp.id = e.colector_propus_id
left join stocare_deseuri s on s.punct_lucru_id = e.punct_lucru_id and s.cod_deseu = e.cod_deseu
group by e.firma_id, e.punct_lucru_id, e.luna, e.cod_deseu, s.tip_stocare, s.stare_fizica;
grant select on evidenta_anexa1 to authenticated;
