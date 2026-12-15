-- Tomberoanele predate lunar (cerut de Cristi, 15.12.2026): firma bifează în fiecare lună, pe punctul de lucru,
-- ce a predat: tipul de deșeu (din tarifele ei), containerul (volumul), câte containere, frecvența de ridicare și
-- câte ridicări au fost în lună. Platforma transformă în lei:
--   preț pe golire = volum × tarif (lei/m³, rotunjit la bani, ca în tabelul de tarife pe golire din Regulamentul
--   Murfatlar, Anexa 2 pct. 6.6); lei = preț pe golire × containere × ridicări pe lună.
--   Ridicările pe lună pot fi zecimale, ca în calculatorul Murfatlar: săptămânal 4,33; la 2 săptămâni 2,15 etc.
--   La lei/t: m³ × densitate / 1000 × tarif.
-- Tariful și densitatea se păstrează pe rând, așa cum erau la salvare.

create table tomberoane_lunare (
  id uuid primary key default gen_random_uuid(),
  firma_id uuid not null references firme (id) on delete cascade,
  punct_lucru_id uuid not null references puncte_lucru (id) on delete cascade,
  luna date not null check (luna = date_trunc('month', luna)::date),
  tarif_id uuid not null references tarife_firma (id),
  -- Fracția colectată (pe formularul UAT: rezidual, reciclabil, biodeșeu). HAG 34 ADI Dobrogea are 2 categorii de
  -- taxă: reciclabile (hârtie, metal, plastic, sticlă) și reziduale inclusiv biodeșeuri; biodeșeul se colectează
  -- separat, dar se plătește cu tariful rezidualelor. Null la alte tipuri de deșeu.
  fractie categorie_tomberon,
  volum_l int not null check (volum_l > 0),
  nr_containere int not null default 1 check (nr_containere > 0),
  frecventa text not null check (length(trim(frecventa)) > 0),   -- ex. „de 2 ori pe săptămână”
  nr_ridicari numeric(6, 2) not null check (nr_ridicari > 0),
  -- Separare incorectă constatată pe luna și fracția respectivă: taxa e de 2 ori tariful
  -- (HAG 34 ADI Dobrogea, cu trimitere la art. 52 alin. (6) din Legea 101/2006; cerut de Cristi, 15.12.2026).
  -- Platforma nu decide singură: firma bifează când i s-a constatat.
  separare_incorecta boolean not null default false,
  -- calculate la salvare
  tarif numeric(12, 2) not null,
  unitate unitate_tarif not null,
  densitate_kg_m3 numeric(8, 2) not null,
  mc numeric(12, 4) not null,
  kg numeric(12, 2) not null,
  valoare_separare_corecta numeric(12, 2) not null,
  valoare numeric(12, 2) not null,                               -- cea aplicată (× 2 la separare incorectă)
  adaugat_de uuid references utilizatori (id) default auth.uid(),
  adaugat_la timestamptz not null default now()
);
create index on tomberoane_lunare (punct_lucru_id, luna);
alter table tomberoane_lunare enable row level security;
alter table tomberoane_lunare force row level security;
create policy citire on tomberoane_lunare for select to authenticated using (public.gestioneaza(firma_id));
create policy scriere on tomberoane_lunare for all to authenticated
  using (public.gestioneaza(firma_id) and public.poate_scrie(firma_id))
  with check (public.gestioneaza(firma_id) and public.poate_scrie(firma_id));
grant select, insert, update, delete on tomberoane_lunare to authenticated;

create or replace function public.trg_tomberoane_lunare()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_t public.tarife_firma; v_p public.puncte_lucru; v_s public.sabloane_uat; v_dens numeric; v_sf date;
begin
  select * into v_p from public.puncte_lucru where id = new.punct_lucru_id;
  if v_p.firma_id is distinct from new.firma_id then raise exception 'Punctul de lucru nu aparține firmei.'; end if;
  select * into v_t from public.tarife_firma where id = new.tarif_id;
  if v_t.firma_id is distinct from new.firma_id then raise exception 'Tariful nu aparține firmei.'; end if;
  if v_t.punct_lucru_id is not null and v_t.punct_lucru_id <> new.punct_lucru_id then
    raise exception 'Tariful e al altui punct de lucru.';
  end if;
  new.fractie := coalesce(new.fractie, v_t.categorie);
  if v_t.categorie is null and new.fractie is not null then raise exception 'Alt tip de deșeu nu e o fracție a declarației.'; end if;
  if v_t.categorie is not null and new.fractie <> v_t.categorie
     and not (v_t.categorie = 'reziduale' and new.fractie = 'biodegradabile') then
    raise exception 'Tariful ales nu e al acestei fracții.';
  end if;
  v_sf := (new.luna + interval '1 month' - interval '1 day')::date;
  if v_t.valabil_de_la > v_sf or (v_t.valabil_pana_la is not null and v_t.valabil_pana_la < new.luna) then
    raise exception 'Tariful nu e valabil în luna aleasă.';
  end if;
  -- Densitatea: a tipului de deșeu adăugat de firmă; la fracții, cea a UAT-ului (SMID); altfel tabelul densităților.
  v_dens := v_t.densitate_kg_m3;
  if v_dens is null and new.fractie is not null then
    v_s := public.sablon_valabil(v_p.uat_id, extract(year from new.luna)::int);
    select tc.densitate_kg_m3 into v_dens from public.tarife_categorii tc
      where tc.sablon_uat_id = v_s.id and tc.categorie = new.fractie;
    v_dens := coalesce(v_dens, public.densitate_cod(case new.fractie when 'reciclabile' then '15 01 06'
                                                      when 'biodegradabile' then '20 01 08' else '20 03 01' end));
  end if;
  if v_dens is null then
    select avg(public.densitate_cod(c)) into v_dens from unnest(v_t.coduri_deseuri) c;
  end if;
  v_dens := coalesce(v_dens, 320);
  new.tarif := v_t.tarif;
  new.unitate := v_t.unitate;
  new.densitate_kg_m3 := round(v_dens, 2);
  new.mc := round(new.volum_l / 1000.0 * new.nr_containere * new.nr_ridicari, 4);
  new.kg := round(new.mc * new.densitate_kg_m3, 2);
  new.valoare_separare_corecta := round(case when v_t.unitate = 'tona' then new.mc * new.densitate_kg_m3 / 1000 * v_t.tarif
                                             else round(new.volum_l / 1000.0 * v_t.tarif, 2) * new.nr_containere * new.nr_ridicari end, 2);
  new.valoare := new.valoare_separare_corecta * case when new.separare_incorecta then 2 else 1 end;
  return new;
end $$;
create trigger calcul before insert or update on tomberoane_lunare for each row execute function public.trg_tomberoane_lunare();

-- Corelarea cu specificul activității: kg bifate în lună (volum × densitate) pe fiecare fracție, față de cantitatea
-- după normă (indicatorii punctului × norma UAT) din ultima estimare a anului, împărțită la 12. Norma e un minim:
-- sub ea, platforma semnalează automat.
create or replace function public.corelare_tomberoane(p_firma uuid, p_luna date)
returns table (punct_lucru_id uuid, categorie categorie_tomberon, kg_bifat numeric, kg_norma_luna numeric, sub_norma boolean)
language sql stable security invoker set search_path = '' as $$
  with e as (
    select distinct on (es.punct_lucru_id) es.punct_lucru_id, es.detaliu
    from public.estimari es
    where es.firma_id = p_firma and es.an = extract(year from p_luna)::int
    order by es.punct_lucru_id, es.calculat_la desc
  ), n as (
    select e.punct_lucru_id, (c ->> 'categorie')::public.categorie_tomberon categorie,
           round((c ->> 'kg_norma')::numeric / 12, 2) kg_norma_luna
    from e, jsonb_array_elements(coalesce(e.detaliu -> 'categorii', '[]')) c
    where c ? 'kg_norma'
  ), b as (
    select t.punct_lucru_id, t.fractie categorie, sum(t.kg) kg
    from public.tomberoane_lunare t
    where t.firma_id = p_firma and t.luna = date_trunc('month', p_luna)::date and t.fractie is not null
    group by 1, 2
  )
  select coalesce(n.punct_lucru_id, b.punct_lucru_id), coalesce(n.categorie, b.categorie),
         coalesce(b.kg, 0), n.kg_norma_luna, coalesce(b.kg, 0) < n.kg_norma_luna
  from n full join b on b.punct_lucru_id = n.punct_lucru_id and b.categorie = n.categorie
  where exists (select 1 from b b2 where b2.punct_lucru_id = coalesce(n.punct_lucru_id, b.punct_lucru_id));
$$;
grant execute on function public.corelare_tomberoane(uuid, date) to authenticated;
