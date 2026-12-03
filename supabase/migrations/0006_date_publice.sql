-- Date publice încărcate pe 2026-12-03, fiecare cu sursa ei.

-- Comuna Topalu lipsea din lista inițială (județul are 3 municipii, 9 orașe, 58 comune).
insert into uat (denumire, judet, tip, adi) values ('Topalu', 'Constanța', 'comuna', 'ADI Dobrogea');

-- Zonele de colectare ale sistemului integrat (SMID) din județul Constanța.
-- Sursa: Studiu de oportunitate pentru delegarea gestiunii deșeurilor în județul Constanța,
-- oct. 2020, Tabel 2-1 (anexă la proiect HCL nr. 5, Techirghiol):
-- https://www.primariatechirghiol.ro/wp-content/uploads/2021/04/Anexa-2-la-PROIECT-HCL-NR.5-S.O.F-Constanta_SMID.pdf
-- UAT-urile care nu apar în tabel (ex. Mangalia, Năvodari, Costinești) rămân fără zonă: de completat.
update uat set zona = 'Zona 1 Constanța' where judet = 'Constanța' and denumire = any (array[
  'Constanța','Murfatlar','Ovidiu','Corbu','Fântânele','Grădina','Istria','Lumina','Mihai Viteazu',
  'Mihail Kogălniceanu','Săcele','Târgușor','Valu lui Traian']);
update uat set zona = 'Zona 2 Eforie' where judet = 'Constanța' and denumire = any (array[
  'Negru Vodă','Techirghiol','Eforie','Agigea','Amzacea','Bărăganu','Cerchezu','Chirnogeni','Comana',
  'Cumpăna','Limanu','Mereni','Pecineaga','Topraisar','Tuzla']);
update uat set zona = 'Zona 3 Deleni' where judet = 'Constanța' and denumire = any (array[
  'Adamclisi','Aliman','Băneasa','Deleni','Dobromir','Dumbrăveni','Independența','Ion Corvin','Lipnița',
  'Oltina','Ostrov']);
update uat set zona = 'Zona 4 Cernavodă' where judet = 'Constanța' and denumire = any (array[
  'Cernavodă','Rasova','Saligny','Siliștea']);
update uat set zona = 'Zona 5 Hârșova' where judet = 'Constanța' and denumire = any (array[
  'Hârșova','Ciobanu','Crucea','Gârliciu','Ghindărești','Horia','Pantelimon','Saraiu','Topalu','Vulturu']);
update uat set zona = 'Zona 6 Medgidia' where judet = 'Constanța' and denumire = any (array[
  'Medgidia','Castelu','Ciocârlia','Cobadin','Cuza Vodă','Mircea Vodă','Nicolae Bălcescu','Peștera','Tortoman']);

-- Operatorii de salubrizare cunoscuți din documente publice.
-- Constanța: Polaris M Holding SRL (concesiune, HCL 320/2023 citat în proiectul HCL privind taxa de salubrizare):
-- https://primaria-constanta.ro/wp-content/uploads/2024/09/proiect-HCL-taxa-salubrizare.pdf
update uat set operator_salubrizare = 'Polaris M Holding SRL' where judet = 'Constanța' and denumire = 'Constanța';
-- Cogealac: colectare prin Serviciul Local de Salubrizare Cogealac; sortare/TMB/depozitare IRIDEX GRUP SALUBRIZARE SRL.
-- Sursa: HCL Cogealac 35/2025: https://www.primariacogealac.ro/wp-content/uploads/2026/01/HCL-35-2025.pdf
update uat set operator_salubrizare = 'Serviciul Local de Salubrizare Cogealac' where judet = 'Constanța' and denumire = 'Cogealac';
