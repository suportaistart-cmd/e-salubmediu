-- Registrul deșeurilor și anexele (Cristi, 16.12.2026): cantitățile predate se iau automat din declarație,
-- iar declarația sunt chiar tomberoanele declarate (formularul Murfatlar: recipient × frecvență, lună de lună).
-- Deci, pe punct de lucru, lună și fracție, cantitatea considerată predată operatorului UAT = tomberoanele bifate
-- (m³ × densitate = kg). Unde luna nu are tomberoane bifate, rămâne cantitatea din declarația anuală (ca înainte).
-- Dacă firma a predat mai mult și are documentul care confirmă predarea (aviz, certificat, Anexa 3), se ia
-- cantitatea din document: pe lună, cod și operator, predat = maximul dintre cantitatea declarată și suma
-- predărilor cu document. Predările cu document rămân toate în evidență, cu documentul lor; rândul declarat
-- rămâne doar cu diferența până la cantitatea declarată (dispare când documentele o acoperă).
-- Tipurile de deșeu adăugate de firmă (fără fracție) nu fac parte din declarația UAT: intră doar prin predări.
create or replace view predari_efective with (security_invoker = true) as
with p as (
  select pr.*, date_trunc('month', pr.data)::date as luna from predari pr
), tomb as (
  select (array_agg(t.id order by t.id))[1] id, t.firma_id, t.punct_lucru_id, t.luna, t.fractie,
         case t.fractie when 'reciclabile' then '15 01 06' when 'biodegradabile' then '20 01 08' else '20 03 01' end cod_deseu,
         sum(t.kg) kg, (sum(t.mc) * 1000)::numeric(12,2) litri, round(sum(t.kg) / nullif(sum(t.mc), 0), 2)::numeric(8,2) densitate
  from tomberoane_lunare t where t.fractie is not null
  group by t.firma_id, t.punct_lucru_id, t.luna, t.fractie
), operator as (
  -- operatorul UAT al punctului: din contractul cu operatorul, altfel cel desemnat de UAT
  select pl.id punct_lucru_id,
         coalesce((select ct.colector_id from contracte ct
                   where ct.firma_id = pl.firma_id and ct.tip = 'operator_uat' and ct.colector_id is not null
                     and (ct.punct_lucru_id is null or ct.punct_lucru_id = pl.id)
                   order by ct.data desc limit 1), u.operator_colector_id) colector_id
  from puncte_lucru pl join uat u on u.id = pl.uat_id
), declarat as (
  -- tomberoanele declarate (bifate)
  select t.id, t.firma_id, t.punct_lucru_id, o.colector_id, null::uuid colector_propus_id, null::uuid contract_id,
         t.cod_deseu, t.kg::numeric(14,3) cantitate_kg, t.litri volum_litri, t.densitate densitate_kg_m3,
         (t.luna + interval '1 month - 1 day')::date data, 'declaratie'::sursa_predare sursa,
         'tomberoane declarate'::text tip_document, null::text numar_document, null::uuid document_id,
         null::uuid declaratie_id, null::timestamptz confirmat_la,
         (case when t.fractie = 'reziduale' then 'rezidual' else 'reciclare' end)::destinatie_predare destinatie,
         null::text operatie, null::text avertisment, null::int anexa3_numar, null::uuid introdus_de,
         null::timestamptz introdus_la, 'AS'::text mijloc_transport, t.luna
  from tomb t left join operator o on o.punct_lucru_id = t.punct_lucru_id
  where t.kg > 0
  union all
  -- declarația anuală, doar în lunile fără tomberoane bifate
  select p.id, p.firma_id, p.punct_lucru_id, p.colector_id, p.colector_propus_id, p.contract_id, p.cod_deseu,
         p.cantitate_kg, p.volum_litri, p.densitate_kg_m3, p.data, p.sursa, p.tip_document, p.numar_document,
         p.document_id, p.declaratie_id, p.confirmat_la, p.destinatie, p.operatie, p.avertisment, p.anexa3_numar,
         p.introdus_de, p.introdus_la, p.mijloc_transport, p.luna
  from p where p.sursa = 'declaratie'
    and not exists (select 1 from tomb t where t.punct_lucru_id = p.punct_lucru_id and t.luna = p.luna)
), doc as (
  select punct_lucru_id, luna, cod_deseu, colector_id, sum(cantitate_kg) kg
  from p where sursa = 'document' group by 1, 2, 3, 4
)
select d.id, d.firma_id, d.punct_lucru_id, d.colector_id, d.colector_propus_id, d.contract_id, d.cod_deseu,
       (d.cantitate_kg - coalesce(doc.kg, 0))::numeric(14,3) cantitate_kg, d.volum_litri, d.densitate_kg_m3, d.data,
       d.sursa, d.tip_document, d.numar_document, d.document_id, d.declaratie_id, d.confirmat_la, d.destinatie,
       d.operatie, d.avertisment, d.anexa3_numar, d.introdus_de, d.introdus_la, d.mijloc_transport, d.luna
from declarat d
left join doc on doc.punct_lucru_id = d.punct_lucru_id and doc.luna = d.luna and doc.cod_deseu = d.cod_deseu
             and doc.colector_id is not distinct from d.colector_id
where d.cantitate_kg - coalesce(doc.kg, 0) > 0
union all
select p.id, p.firma_id, p.punct_lucru_id, p.colector_id, p.colector_propus_id, p.contract_id, p.cod_deseu,
       p.cantitate_kg, p.volum_litri, p.densitate_kg_m3, p.data, p.sursa, p.tip_document, p.numar_document,
       p.document_id, p.declaratie_id, p.confirmat_la, p.destinatie, p.operatie, p.avertisment, p.anexa3_numar,
       p.introdus_de, p.introdus_la, p.mijloc_transport, p.luna
from p where p.sursa = 'document';
grant select on predari_efective to authenticated;
