-- Decizia de impunere (Cristi, 16.12.2026): „declarația depusă de societate la UAT poate fi impusă diferit față de ea,
-- după regulile lor”. UAT-ul certifică: platforma nu judecă decizia, doar o înregistrează.
--   - motivul diferenței nu mai e obligatoriu (diferența se calculează și se arată);
--   - firma poate trece cantitățile impuse pe fracții (m³ pe an, ca pe formularul UAT); din acel moment cantitățile
--     din registru pentru declarația respectivă urmează decizia (lunile ei, proporțional pe fiecare fracție), iar
--     suma de plată din registrul pe an e cea din decizie.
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

-- Cantitățile impuse intră în registru: predările considerate din declarație (neconfirmate de operator) se
-- recalculează pe fiecare fracție: kg lunar din declarație × (kg impuse / kg declarate pe an).
create or replace function public.trg_decizie_cantitati()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_d public.declaratii; v_p public.puncte_lucru; v_s public.sabloane_uat; v_cat text; v_mc numeric; v_dens numeric;
  v_decl numeric; v_k numeric; v_cod text;
begin
  if new.declaratie_id is null then return null; end if;
  select * into v_d from public.declaratii where id = new.declaratie_id;
  select * into v_p from public.puncte_lucru where id = v_d.punct_lucru_id;
  v_s := public.sablon_valabil(v_p.uat_id, v_d.an);
  -- și în lunile închise: e o corectură, cu motivul în jurnal
  perform set_config('salub.corectura', 'da', true);
  perform set_config('salub.motiv', 'Decizia de impunere nr. ' || new.numar || ' din ' || new.data, true);
  foreach v_cat in array array['reziduale', 'reciclabile', 'biodegradabile'] loop
    v_mc := case v_cat when 'reziduale' then new.reziduale_mc when 'reciclabile' then new.reciclabile_mc else new.biodegradabile_mc end;
    continue when v_mc is null;
    v_cod := case v_cat when 'reciclabile' then '15 01 06' when 'biodegradabile' then '20 01 08' else '20 03 01' end;
    select tc.densitate_kg_m3 into v_dens from public.tarife_categorii tc
      where tc.sablon_uat_id = v_s.id and tc.categorie = v_cat::public.categorie_tomberon;
    v_dens := coalesce(v_dens, public.densitate_cod(v_cod), 350);
    v_decl := public.total_luni(v_d.luni, v_cat, 'kg');
    continue when coalesce(v_decl, 0) = 0;
    v_k := v_mc * v_dens / v_decl;
    update public.predari pr
      set cantitate_kg = round((v_d.luni -> v_cat -> 'registru' ->> (extract(month from pr.data)::int - 1))::numeric * v_k, 3)
    where pr.declaratie_id = v_d.id and pr.cod_deseu = v_cod and pr.sursa = 'declaratie' and pr.confirmat_la is null
      and (v_d.luni -> v_cat -> 'registru' ->> (extract(month from pr.data)::int - 1))::numeric * v_k > 0;
  end loop;
  perform set_config('salub.corectura', '', true);
  perform set_config('salub.motiv', '', true);
  return null;
end $$;
create trigger cantitati after insert or update of reziduale_mc, reciclabile_mc, biodegradabile_mc on decizii_impunere
  for each row execute function public.trg_decizie_cantitati();

create or replace view registru_anual with (security_invoker = true) as
select r.*, coalesce(k.kg, 0) contracte_separate_kg, r.total_kg - coalesce(k.kg, 0) uat_kg
from (
with ev as (
  select e.firma_id, e.punct_lucru_id, extract(year from e.luna)::int an,
         sum(e.total_kg) filter (where e.cod_deseu = '20 03 01') reziduale_kg,
         sum(e.total_kg) filter (where e.cod_deseu <> '20 03 01' and e.cod_deseu not in ('20 01 08', '20 02 01')) reciclabile_kg,
         sum(e.total_kg) filter (where e.cod_deseu in ('20 01 08', '20 02 01')) biodegradabile_kg,
         sum(e.total_kg) total_kg
  from evidenta_lunara e group by 1, 2, 3
), dec as (
  select distinct on (d.punct_lucru_id, d.an) d.firma_id, d.punct_lucru_id, d.an, d.id declaratie_id, d.tip, d.versiune,
         -- suma impusă de UAT prin decizia de impunere, dacă e încărcată (UAT-ul certifică); altfel cea declarată
         coalesce((select z.suma from decizii_impunere z where z.declaratie_id = d.id order by z.data desc limit 1), d.suma) suma,
         d.numar_inregistrare, d.depusa_la
  from declaratii d where d.confirmata_la is not null
  order by d.punct_lucru_id, d.an, d.versiune desc
), pl as (
  select d.punct_lucru_id, d.an, sum(p.suma) platit, count(*) nr_plati
  from plati p
  join declaratii d on d.id = coalesce(p.declaratie_id, (select z.declaratie_id from decizii_impunere z where z.id = p.decizie_id))
  where p.document_id is not null
  group by 1, 2
)
select coalesce(ev.firma_id, dec.firma_id) firma_id, coalesce(ev.punct_lucru_id, dec.punct_lucru_id) punct_lucru_id,
       coalesce(ev.an, dec.an) an,
       coalesce(ev.reziduale_kg, 0) reziduale_kg, coalesce(ev.reciclabile_kg, 0) reciclabile_kg,
       coalesce(ev.biodegradabile_kg, 0) biodegradabile_kg, coalesce(ev.total_kg, 0) total_kg,
       dec.declaratie_id, dec.tip, dec.versiune, dec.numar_inregistrare, dec.depusa_la,
       coalesce(dec.suma, 0) datorat, coalesce(pl.platit, 0) platit, coalesce(dec.suma, 0) - coalesce(pl.platit, 0) rest_de_plata
from ev
full join dec on dec.punct_lucru_id = ev.punct_lucru_id and dec.an = ev.an
left join pl on pl.punct_lucru_id = coalesce(ev.punct_lucru_id, dec.punct_lucru_id) and pl.an = coalesce(ev.an, dec.an)
) r
left join (select punct_lucru_id, an, sum(cantitate_kg) kg from registru_contracte group by 1, 2) k
  on k.punct_lucru_id = r.punct_lucru_id and k.an = r.an;
grant select on registru_anual to authenticated;
