-- IRIDEX GROUP SALUBRIZARE SRL (București, Șos. București-Ploiești 9-13), operator ADI Dobrogea.
-- Nu apare în lista ANRSC din 02.11.2026. CUI-ul nu a putut fi verificat dintr-o sursă publică:
-- rămâne un marcaj până îl completează administratorul platformei (CUI-ul e obligatoriu și unic).
insert into colectori (cui, denumire, adresa, este_operator_uat)
values ('DE-VERIFICAT-IRIDEX', 'IRIDEX GROUP SALUBRIZARE SRL', 'București, Șos. București-Ploiești nr. 9-13', true)
on conflict (cui) do nothing;

-- Zona 2 ADI Dobrogea (Lot 2): contract 12/31.07.2024, activitate de la 01.01.2025.
-- Surse: https://www.ziuaconstanta.ro/stiri/actualitate/iridex-group-salubrizare-srl-distribuie-de-azi-7-noiembrie-2024-europubele-in-mai-multe-localitati-din-judetul-constanta-lista-completa-document-876972.html
-- și raportul Curții de Conturi privind ADI Dobrogea (nr. 32787/05.05.2026).
-- Topalu: contract direct 01.05–31.12.2026:
-- https://www.ziuaconstanta.ro/informatii/achizitii-licitatii-vanzari/cumparari-directe-constanta-pimaria-topalu-a-atribuit-contract-de-salubrizare-catre-iridex-group-salubrizare-srl-pentru-gestionarea-deseurilor-in-2026-document-935898.html
update uat u set operator_colector_id = c.id, operator_salubrizare = 'IRIDEX GROUP SALUBRIZARE SRL'
from colectori c
where c.cui = 'DE-VERIFICAT-IRIDEX' and u.judet = 'Constanța' and u.operator_colector_id is null
  and u.denumire = any (array['Negru Vodă','Techirghiol','Eforie','Amzacea','Bărăganu','Cerchezu','Chirnogeni',
                              'Comana','Cumpăna','Mereni','Pecineaga','Topraisar','Tuzla','Topalu']);
