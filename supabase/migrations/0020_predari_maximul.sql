-- Registrul deșeurilor și anexele (Cristi, 16.12.2026): cantitățile predate se iau automat din declarație
-- (cantitatea declarată se consideră predată operatorului UAT); dacă firma a predat mai mult și are documentul
-- care confirmă predarea, se ia cantitatea din document.
-- Pe lună, cod și operator: predat = maximul dintre cantitatea declarată și suma predărilor cu document.
-- Predările cu document rămân toate în evidență (cu documentul lor); rândul din declarație rămâne doar cu
-- diferența până la cantitatea declarată (dispare când documentele o acoperă).
-- Până acum, o cântărire reală înlocuia declarația chiar și când era mai mică.
create or replace view predari_efective with (security_invoker = true) as
with p as (
  select pr.*, date_trunc('month', pr.data)::date as luna from predari pr
), doc as (
  select punct_lucru_id, luna, cod_deseu, colector_id, sum(cantitate_kg) kg
  from p where sursa = 'document' group by 1, 2, 3, 4
), r as (
  select p.id, p.firma_id, p.punct_lucru_id, p.colector_id, p.colector_propus_id, p.contract_id, p.cod_deseu,
         case when p.sursa = 'declaratie' then (p.cantitate_kg - coalesce(doc.kg, 0))::numeric(14,3) else p.cantitate_kg end as cantitate_kg,
         p.volum_litri, p.densitate_kg_m3, p.data, p.sursa, p.tip_document, p.numar_document, p.document_id,
         p.declaratie_id, p.confirmat_la, p.destinatie, p.operatie, p.avertisment, p.anexa3_numar, p.introdus_de,
         p.introdus_la, p.mijloc_transport, p.luna
  from p
  left join doc on p.sursa = 'declaratie' and doc.punct_lucru_id = p.punct_lucru_id and doc.luna = p.luna
                and doc.cod_deseu = p.cod_deseu and doc.colector_id = p.colector_id
)
select * from r where cantitate_kg > 0;
grant select on predari_efective to authenticated;
