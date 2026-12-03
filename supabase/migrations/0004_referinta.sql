-- SalubMediu: date de referință (comune).
-- Surse: Lista europeană a deșeurilor (Decizia 2000/532/CE, preluată în OUG 92/2021),
-- SR 13400:2016 (preluat în regulamentul Țuțora, Anexa 4), tabelul de densități din documentul de design.

insert into coduri_deseuri (cod, denumire, periculos, capitol) values
('08 03 18', 'deșeuri de tonere de imprimare, altele decât cele specificate la 08 03 17', false, '08'),
('13 02 08', 'alte uleiuri de motor, de transmisie și de ungere', true, '13'),
('13 05 02', 'nămoluri de la separatoarele ulei/apă', true, '13'),
('13 05 07', 'ape uleioase de la separatoarele ulei/apă', true, '13'),
('15 01 01', 'ambalaje de hârtie și carton', false, '15'),
('15 01 02', 'ambalaje de materiale plastice', false, '15'),
('15 01 03', 'ambalaje de lemn', false, '15'),
('15 01 04', 'ambalaje metalice', false, '15'),
('15 01 05', 'ambalaje de materiale compozite', false, '15'),
('15 01 06', 'ambalaje amestecate', false, '15'),
('15 01 07', 'ambalaje de sticlă', false, '15'),
('15 01 09', 'ambalaje din materiale textile', false, '15'),
('15 01 10', 'ambalaje care conțin reziduuri sau sunt contaminate cu substanțe periculoase', true, '15'),
('15 02 02', 'absorbanți, materiale filtrante, materiale de lustruire, îmbrăcăminte de protecție contaminate cu substanțe periculoase', true, '15'),
('16 01 03', 'anvelope scoase din uz', false, '16'),
('16 01 07', 'filtre de ulei', true, '16'),
('16 01 17', 'metale feroase', false, '16'),
('16 02 14', 'echipamente casate, altele decât cele specificate de la 16 02 09 la 16 02 13', false, '16'),
('16 06 01', 'baterii cu plumb', true, '16'),
('17 09 04', 'deșeuri amestecate de la construcții și demolări, altele decât cele specificate la 17 09 01, 17 09 02 și 17 09 03', false, '17'),
('18 01 01', 'obiecte ascuțite (cu excepția 18 01 03)', false, '18'),
('18 01 02', 'fragmente și organe umane, inclusiv recipiente de sânge și sânge conservat (cu excepția 18 01 03)', false, '18'),
('18 01 03', 'deșeuri a căror colectare și eliminare fac obiectul unor măsuri speciale privind prevenirea infecțiilor', true, '18'),
('18 01 09', 'medicamente, altele decât cele specificate la 18 01 08', false, '18'),
('20 01 01', 'hârtie și carton', false, '20'),
('20 01 02', 'sticlă', false, '20'),
('20 01 08', 'deșeuri biodegradabile de la bucătării și cantine', false, '20'),
('20 01 10', 'îmbrăcăminte', false, '20'),
('20 01 11', 'textile', false, '20'),
('20 01 21', 'tuburi fluorescente și alte deșeuri cu conținut de mercur', true, '20'),
('20 01 25', 'uleiuri și grăsimi comestibile', false, '20'),
('20 01 34', 'baterii și acumulatori, altele decât cele specificate la 20 01 33', false, '20'),
('20 01 36', 'echipamente electrice și electronice casate, altele decât cele specificate la 20 01 21, 20 01 23 și 20 01 35', false, '20'),
('20 01 38', 'lemn, altul decât cel specificat la 20 01 37', false, '20'),
('20 01 39', 'materiale plastice', false, '20'),
('20 01 40', 'metale', false, '20'),
('20 02 01', 'deșeuri biodegradabile', false, '20'),
('20 03 01', 'deșeuri municipale amestecate', false, '20'),
('20 03 07', 'deșeuri voluminoase', false, '20');

insert into densitati (fractie, coduri, kg_m3, interval_surse, surse) values
('Reziduale, amestec', '{20 03 01}', 320, '74–400', 'ADI Dobrogea Zona 2 (raport tarife, de confirmat); Cisnădie 260; Blaj 250; ADI Bistrița-Năsăud 350; Irlanda 200/400'),
('Hârtie și carton', '{20 01 01,15 01 01}', 70, '34–225', 'Viena; Merseyside; US EPA 2016'),
('Plastic', '{20 01 39,15 01 02}', 25, '10–78', 'Viena; Merseyside; US EPA 2016'),
('Metal, doze', '{20 01 40,15 01 04}', 50, '26–104', 'Viena; Merseyside; US EPA 2016'),
('Reciclabile amestecate', '{15 01 06}', 70, '30–100', 'Cisnădie 30; Blaj 70; ADI Bistrița-Năsăud 100'),
('Sticlă', '{20 01 02,15 01 07}', 290, '225–313', 'Viena; US EPA 2016'),
('Resturi alimentare', '{20 01 08}', 425, '235–1000', 'Merseyside; Cisnădie 440; US EPA 2016'),
('Deșeuri verzi', '{20 02 01}', 230, '133–231', 'Merseyside; US EPA 2016; Viena'),
('Lemn', '{20 01 38,15 01 03}', 300, '100–390', 'Merseyside; BHAS; US EPA 2016'),
('Textile', '{20 01 11,20 01 10,15 01 09}', 100, '74–400', 'US EPA 2016; BHAS; Irlanda (încredere mică)'),
('Voluminoase', '{20 03 07}', 300, '—', 'ADI Bistrița-Năsăud'),
('Construcții, inerte', '{17 09 04}', 1500, '—', 'ADI Bistrița-Năsăud; Irlanda');

insert into indicatori (cod, denumire, unitate, document_doveditor) values
('angajat', 'Angajați', 'angajat', 'Extras REVISAL (doar numărul de angajați)'),
('mp10', 'Suprafață', '10 m²', 'Contract de închiriere sau act de proprietate'),
('mp', 'Suprafață spălătorie', 'm²', 'Contract de închiriere sau act de proprietate'),
('masa', 'Mese preparate pe zi', 'masă', 'Evidența producției sau declarație pe proprie răspundere'),
('client', 'Clienți pe zi', 'client', 'Declarație pe proprie răspundere'),
('noapte', 'Nopți de cazare pe zi', 'noapte de cazare', 'Raportul de ocupare'),
('remorca', 'Locuri de camping ocupate pe zi', 'remorcă', 'Raportul de ocupare'),
('elev', 'Elevi', 'elev', 'Situația elevilor înscriși'),
('prescolar', 'Preșcolari', 'preșcolar', 'Situația copiilor înscriși'),
('persoana', 'Persoane cazate', 'persoană', 'Situația persoanelor cazate'),
('pat', 'Paturi', 'pat', 'Autorizația sanitară'),
('vehicul', 'Vehicule spălate pe zi', 'vehicul', 'Evidența serviciilor');

insert into profiluri_activitate (cod, denumire, coduri_caen, coduri_deseuri_tipice) values
('restaurant', 'Restaurant, cantină, cofetărie', '{5610,5629,1071}', '{20 03 01,20 01 08,20 01 25,15 01 01,15 01 02,15 01 07}'),
('bar', 'Bar, cafenea', '{5630}', '{20 03 01,15 01 07,15 01 02,15 01 04}'),
('hotel_1', 'Hotel categoria I', '{5510}', '{20 03 01,20 01 08,20 01 25,15 01 01,15 01 02,15 01 07,20 01 21,20 01 36}'),
('hotel', 'Hotel alte categorii, pensiune', '{5510,5520}', '{20 03 01,20 01 08,20 01 25,15 01 01,15 01 02,15 01 07,20 01 21,20 01 36}'),
('camping', 'Camping', '{5530}', '{20 03 01,15 01 06}'),
('birou', 'Birouri, administrativ', '{6201,6920,7022,6419}', '{20 03 01,20 01 01,15 01 01,08 03 18,20 01 36,20 01 21}'),
('magazin', 'Magazin, comerț cu amănuntul', '{4711,4719,4778}', '{20 03 01,15 01 01,15 01 02,15 01 03,20 01 08}'),
('industrie', 'Industrie, depozit', '{5210}', '{20 03 01,15 01 01,15 01 02,15 01 03}'),
('scoala', 'Școală (fără grădinițe)', '{8520,8531}', '{20 03 01,20 01 01,20 01 08}'),
('gradinita', 'Grădiniță', '{8510}', '{20 03 01,20 01 08}'),
('internat', 'Internat, cămin', '{5590}', '{20 03 01,20 01 08}'),
('camin_batrani', 'Cămin de bătrâni, casă de odihnă', '{8730,8710}', '{20 03 01,20 01 08,18 01 03}'),
('cabinet_medical', 'Cabinet medical, stomatologic (fără paturi)', '{8621,8622,8623}', '{20 03 01,18 01 03,18 01 01,18 01 09}'),
('spital', 'Unitate sanitară cu paturi', '{8610}', '{20 03 01,18 01 03,18 01 01,18 01 02,18 01 09}'),
('spalatorie_auto', 'Spălătorie auto', '{4520}', '{20 03 01,13 05 02,13 05 07,15 01 10}'),
('service_auto', 'Service auto', '{4520}', '{13 02 08,16 01 03,16 01 07,16 06 01,15 02 02,16 01 17}');

-- Normele SR 13400:2016 (sablon_uat_id null = standard). Service auto nu are normă proprie:
-- se folosesc normele de industrie (decizie din analiză).
insert into norme (sablon_uat_id, profil_id, indicator_id, kg_pe_zi, sursa)
select null, p.id, i.id, v.kg, 'SR 13400:2016 (regulament Țuțora, Anexa 4)'
from (values
  ('restaurant', 'masa', 0.96), ('restaurant', 'angajat', 0.22),
  ('bar', 'client', 0.45), ('bar', 'angajat', 0.22),
  ('hotel_1', 'noapte', 1.35), ('hotel_1', 'masa', 0.90), ('hotel_1', 'angajat', 0.22),
  ('hotel', 'noapte', 0.65), ('hotel', 'masa', 0.45), ('hotel', 'angajat', 0.22),
  ('camping', 'remorca', 1.25), ('camping', 'angajat', 0.22),
  ('birou', 'mp10', 0.45), ('birou', 'angajat', 0.22),
  ('magazin', 'mp10', 1.80), ('magazin', 'angajat', 0.22),
  ('industrie', 'mp10', 1.00), ('industrie', 'angajat', 0.22),
  ('service_auto', 'mp10', 1.00), ('service_auto', 'angajat', 0.22),
  ('scoala', 'elev', 0.11), ('scoala', 'angajat', 0.22),
  ('gradinita', 'prescolar', 1.35), ('gradinita', 'angajat', 0.22),
  ('internat', 'persoana', 1.50), ('internat', 'angajat', 0.22),
  ('camin_batrani', 'persoana', 1.35), ('camin_batrani', 'angajat', 0.22),
  ('cabinet_medical', 'angajat', 2.07),
  ('spital', 'pat', 3.62), ('spital', 'angajat', 0.27),
  ('spalatorie_auto', 'mp', 1.80), ('spalatorie_auto', 'angajat', 0.22), ('spalatorie_auto', 'vehicul', 0.22)
) as v(profil, indicator, kg)
join profiluri_activitate p on p.cod = v.profil
join indicatori i on i.cod = v.indicator;

-- UAT-urile din județul Constanța. Municipiul Constanța nu e membru ADI Dobrogea.
-- Lista de verificat cu nomenclatorul SIRUTA înainte de lansare.
insert into uat (denumire, judet, tip, adi) values
('Constanța', 'Constanța', 'municipiu', null),
('Mangalia', 'Constanța', 'municipiu', 'ADI Dobrogea'),
('Medgidia', 'Constanța', 'municipiu', 'ADI Dobrogea');
insert into uat (denumire, judet, tip, adi)
select n, 'Constanța', 'oras', 'ADI Dobrogea' from unnest(array[
  'Băneasa','Cernavodă','Eforie','Hârșova','Murfatlar','Năvodari','Negru Vodă','Ovidiu','Techirghiol']) n;
insert into uat (denumire, judet, tip, adi)
select n, 'Constanța', 'comuna', 'ADI Dobrogea' from unnest(array[
  '23 August','Adamclisi','Agigea','Albești','Aliman','Amzacea','Bărăganu','Castelu','Cerchezu','Chirnogeni',
  'Ciobanu','Ciocârlia','Cobadin','Cogealac','Comana','Corbu','Costinești','Crucea','Cumpăna','Cuza Vodă',
  'Deleni','Dobromir','Dumbrăveni','Fântânele','Gârliciu','Ghindărești','Grădina','Horia','Independența',
  'Ion Corvin','Istria','Limanu','Lipnița','Lumina','Mereni','Mihai Viteazu','Mihail Kogălniceanu','Mircea Vodă',
  'Nicolae Bălcescu','Oltina','Ostrov','Pantelimon','Pecineaga','Peștera','Poarta Albă','Rasova','Saligny',
  'Saraiu','Săcele','Seimeni','Siliștea','Târgușor','Topraisar','Tortoman','Tuzla','Valu lui Traian','Vulturu']) n;

insert into temeiuri_legale (act, articol, rezumat, link, verificat_la) values
('OUG 92/2021', 'art. 48 alin. (1)', 'Evidență lunară cronologică a deșeurilor; transmitere electronică la APM, în sistemul ANPM, până la 15 martie a anului următor.', null, '2026-12-03'),
('OUG 92/2021', 'art. 48 alin. (5)', 'Evidența se păstrează cel puțin 3 ani.', null, '2026-12-03'),
('OUG 92/2021', 'art. 62 alin. (1) lit. a)', 'Amendă 40.000–60.000 lei pentru persoane juridice (art. 8, 16, 17, 23, 24, 27–29, 31, 48, 61 alin. (4)).', null, '2026-12-03'),
('HG 856/2002', 'art. 1, Anexa 1', 'Evidența gestiunii deșeurilor, lunar, pe tip de deșeu.', null, '2026-12-03');

insert into tipuri_obligatii (cod, institutie, denumire, conditie, termen_recurent, an_urmator, temei_id, documente_cerute)
select 'raportare_anuala_apm', 'APM', 'Transmiterea evidenței anuale a deșeurilor la APM (sistemul ANPM)', 'toate', '03-15', true, t.id,
       '{Evidența HG 856 pe anul anterior,Dovada transmiterii}'
from temeiuri_legale t where t.articol = 'art. 48 alin. (1)';
