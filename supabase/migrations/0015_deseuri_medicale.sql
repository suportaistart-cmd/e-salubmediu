-- Modulul pentru deșeurile medicale și veterinare (capitolul 18 din lista deșeurilor).
-- Medicale umane: Normele tehnice aprobate prin Ord. MS 1226/2012 (forma consolidată la 22.10.2025):
--   art. 2 alin. (4) planul propriu de gestionare (conținut-cadru: anexa 4)
--   art. 34 alin. (1)–(2) stocarea temporară a deșeurilor infecțioase: 48 de ore; cel mult 7 zile sub 4°C
--   art. 38 alin. (1)–(2) predarea și transportul pe bază de contract cu operatori autorizați
--   art. 52 alin. (2) raportul anual privind gestiunea deșeurilor (destinatarul și termenul nu sunt în text)
--   art. 55 alin. (2) instruirea personalului, la cel mult 12 luni
--   art. 58 lit. a) coordonatorul, cadru medical certificat de INSP o dată la 3 ani
-- Veterinare (18 02): Ord. 1226/2012 nu le cuprinde; se aplică regulile generale (OUG 92/2021, HG 1061/2008).
-- O normă veterinară specifică nu a fost găsită la sursă.

alter table module_firma drop constraint module_firma_modul_check;
alter table module_firma add constraint module_firma_modul_check
  check (modul in ('ddd', 'periculoase', 'uleiuri', 'risipa', 'autorizatie_mediu', 'medicale'));

alter table documente_anuale drop constraint documente_anuale_tip_check;
alter table documente_anuale add constraint documente_anuale_tip_check
  check (tip in ('raport_uleiuri', 'plan_risipa', 'raport_risipa', 'viza_mediu',
                 'plan_medicale', 'raport_medicale', 'instruire_medicale', 'certificat_coordonator'));

-- Codurile din capitolul 18 care lipseau (Decizia 2000/532/CE; * = periculos).
insert into coduri_deseuri (cod, denumire, periculos, capitol) values
('18 01 04', 'deșeuri a căror colectare și eliminare nu fac obiectul unor măsuri speciale privind prevenirea infecțiilor (îmbrăcăminte, aparate gipsate, lenjerie, scutece)', false, '18'),
('18 01 06', 'chimicale constând din sau conținând substanțe periculoase', true, '18'),
('18 01 07', 'chimicale, altele decât cele specificate la 18 01 06', false, '18'),
('18 01 08', 'medicamente citotoxice și citostatice', true, '18'),
('18 01 10', 'deșeuri de amalgam de la tratamentele stomatologice', true, '18'),
('18 02 01', 'obiecte ascuțite (cu excepția 18 02 02)', false, '18'),
('18 02 02', 'deșeuri a căror colectare și eliminare fac obiectul unor măsuri speciale pentru prevenirea infecțiilor', true, '18'),
('18 02 03', 'deșeuri a căror colectare și eliminare nu fac obiectul unor măsuri speciale pentru prevenirea infecțiilor', false, '18'),
('18 02 05', 'chimicale constând din sau conținând substanțe periculoase', true, '18'),
('18 02 06', 'chimicale, altele decât cele specificate la 18 02 05', false, '18'),
('18 02 07', 'medicamente citotoxice și citostatice', true, '18'),
('18 02 08', 'medicamente, altele decât cele specificate la 18 02 07', false, '18')
on conflict (cod) do nothing;

-- Stocarea deșeurilor infecțioase (18 01 03*), din intervalul dintre două predări la același punct:
-- peste 7 zile depășește și limita cu spațiu frigorific (art. 34). Peste 2 zile e permis doar sub 4°C.
create or replace view medicale_stocare with (security_invoker = true) as
select firma_id, punct_lucru_id, data, anterioara, (data - anterioara) as zile
from (
  select p.firma_id, p.punct_lucru_id, p.data,
         lag(p.data) over (partition by p.punct_lucru_id order by p.data) as anterioara
  from predari p
  where p.cod_deseu = '18 01 03' and p.sursa = 'document'
) x
where anterioara is not null;
grant select on medicale_stocare to authenticated;

insert into temeiuri_legale (act, articol, rezumat, link, verificat_la) values
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 2 alin. (4)', 'Unitatea elaborează și aplică planul propriu de gestionare a deșeurilor medicale (conținut-cadru: anexa 4).', 'https://www.spitalul-municipal-timisoara.ro/storage/media/Tematica%20si%20bibliografie/202511051720-4-1%20NORME%20TEHNICE%20LA%20ORDINUL%201226%20DIN%202012-05-11-2025.pdf', '2026-12-12'),
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 34 alin. (1)–(2)', 'Deșeurile infecțioase se stochează temporar cel mult 48 de ore; cel mult 7 zile sub 4°C (la cabinete, 18 01 03*).', null, '2026-12-12'),
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 38 alin. (1)–(2)', 'Predarea și transportul deșeurilor medicale, pe bază de contract cu operatori autorizați.', null, '2026-12-12'),
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 52 alin. (2)', 'Raport anual privind gestiunea deșeurilor medicale, după metodologia din anexa 2.', null, '2026-12-12'),
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 55 alin. (2)', 'Instruirea personalului privind gestionarea deșeurilor, la cel mult 12 luni.', null, '2026-12-12'),
('Ord. MS 1226/2012 (Norme tehnice)', 'art. 58 lit. a)', 'Coordonatorul activității: cadru medical certificat de INSP o dată la 3 ani.', null, '2026-12-12');
