-- Operatori licențiați ANRSC pentru salubrizare, cu sediul în județul Constanța
-- (doar activitățile S = salubrizare și C = colectare separată și transport).
-- Sursa: ANRSC, „Evidența licențelor valabile la data de 02.11.2026”:
-- https://www.anrsc.ro/wp-content/uploads/2026/11/evidenta-licente-sal-02.11.2026.pdf
-- CUI = cifrele din „Cod operator” ANRSC (de verificat la ONRC/ANAF).
-- Licența ANRSC nu listează coduri de deșeuri, deci nu dă singură drept la „reciclare”.
with d(cui, denumire, adresa, licenta, operatii, valabil_de_la, valabil_pana_la) as (values
  ('12079629', 'POLARIS M HOLDING SRL', 'Constanța', '7438/19.11.2025', '{S}'::text[], date '2025-11-19', date '2030-11-19'),
  ('14004916', 'OVI-PRESTCON SRL', 'Ovidiu', '7592/25.02.2026', '{S}', date '2026-02-25', date '2030-01-30'),
  ('27302965', 'SALUBRIZARE ȘI GOSPODĂRIE CUMPĂNA SRL', 'Cumpăna', '6647/09.02.2024', '{S}', date '2024-02-09', date '2028-10-25'),
  ('30860945', 'UTILITĂȚI PUBLICE GOSPODĂRIA COMUNALĂ SRL', 'Cernavodă', '7045/22.01.2025', '{S}', date '2025-01-22', date '2029-04-30'),
  ('35613504', 'SERVICIUL COMUNITAR DE UTILITĂȚI PUBLICE ALBEȘTI', 'Albești', '6927/25.09.2024', '{C}', date '2024-09-25', date '2029-09-25'),
  ('37683905', 'LIMANU VERDE SERVICII DE CURĂȚENIE SRL', 'Limanu', '6563/04.12.2023', '{S}', date '2023-12-04', date '2028-04-21'),
  ('38462996', 'SERVICIUL LOCAL DE SALUBRIZARE COGEALAC', 'Cogealac', '7436/19.11.2025', '{C}', date '2025-11-19', date '2030-11-19'),
  ('38732070', 'SERVICIUL LOCAL DE SALUBRIZARE LUMINA', 'Lumina', '6909/10.09.2024', '{S}', date '2024-09-10', date '2029-09-10'),
  ('41951917', 'AGIGEA SERV CONSTRUCT SRL', 'Agigea', '7528/20.01.2026', '{S}', date '2026-01-20', date '2030-09-29'),
  ('43419585', 'ALACAP SRL', 'Poarta Albă', '7634/02.04.2026', '{S}', date '2026-04-02', date '2030-11-06')
), c as (
  insert into colectori (cui, denumire, adresa, este_operator_uat)
  select cui, denumire, adresa, true from d
  on conflict (cui) do update set denumire = excluded.denumire
  returning id, cui
)
insert into autorizatii_colectori (colector_id, numar, emitent, coduri_deseuri, operatii, valabil_de_la, valabil_pana_la, document_link)
select c.id, 'Licență ANRSC ' || d.licenta, 'ANRSC', '{}', d.operatii, d.valabil_de_la, d.valabil_pana_la,
       'https://www.anrsc.ro/wp-content/uploads/2026/11/evidenta-licente-sal-02.11.2026.pdf'
from d join c on c.cui = d.cui;

-- Operatorul UAT, unde sursa o confirmă (HCL citat în 0006 sau serviciul local al comunei).
update uat u set operator_colector_id = c.id
from (values ('Constanța', '12079629'), ('Cogealac', '38462996'), ('Lumina', '38732070'), ('Albești', '35613504')) v(uat, cui)
join colectori c on c.cui = v.cui
where u.judet = 'Constanța' and u.denumire = v.uat;
update uat set operator_salubrizare = 'Serviciul Local de Salubrizare Lumina' where judet = 'Constanța' and denumire = 'Lumina';
update uat set operator_salubrizare = 'Serviciul Comunitar de Utilități Publice Albești' where judet = 'Constanța' and denumire = 'Albești';
