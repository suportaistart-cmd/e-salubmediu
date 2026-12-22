// Testul de izolare între firme și regulile impuse în baza de date.
// Rulează pe un Postgres local: DATABASE_URL=postgres://postgres@localhost:54329/postgres npm run test:db
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const adminUrl = process.env.DATABASE_URL ?? 'postgres://postgres@localhost:54329/postgres';
const dbName = `salub_test_${process.pid}`;
let admin, db;

async function sql(text, params) { return db.query(text, params); }

// Rulează o funcție ca utilizator autentificat (rol authenticated + auth.uid()).
async function ca(userId, fn) {
  const c = await db.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await c.query('set local role authenticated');
    const r = await fn((t, p) => c.query(t, p));
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

async function user(email, adminPlatforma = false) {
  const { rows } = await sql('insert into auth.users (email) values ($1) returning id', [email]);
  if (adminPlatforma) await sql('update utilizatori set este_admin_platforma = true where id = $1', [rows[0].id]);
  return rows[0].id;
}

let A, B, opA, consA, platf, firmaA, firmaB, punctA, punctB, uatId, colector, sablon;

before(async () => {
  admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`create database ${dbName}`);
  const u = new URL(adminUrl); u.pathname = `/${dbName}`;
  db = new pg.Pool({ connectionString: u.toString() });
  await sql(readFileSync(join(root, 'tests/db/supabase_shim.sql'), 'utf8'));
  const dir = join(root, 'supabase/migrations');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await sql(readFileSync(join(dir, f), 'utf8'));
  }

  A = await user('a@firma-a.ro');
  B = await user('b@firma-b.ro');
  opA = await user('operator@firma-a.ro');
  consA = await user('consultant@cabinet.ro');
  platf = await user('admin@salubmediu.ro', true);

  firmaA = await ca(A, async (q) => (await q(`select creeaza_firma('RO12345678', 'Firma A SRL') as id`)).rows[0].id);
  firmaB = await ca(B, async (q) => (await q(`select creeaza_firma('87654321', 'Firma B SRL') as id`)).rows[0].id);

  uatId = (await sql(`select id from uat where denumire = 'Cogealac'`)).rows[0].id;
  colector = (await sql(`insert into colectori (cui, denumire, este_operator_uat) values ('111', 'Operator Test', true) returning id`)).rows[0].id;
  await sql(`insert into autorizatii_colectori (colector_id, numar, coduri_deseuri, operatii, valabil_pana_la)
             values ($1, 'AM-1', '{20 03 01,15 01 01}', '{R13}', '2030-12-31')`, [colector]);
  sablon = (await sql(`insert into sabloane_uat (uat_id, valabil_de_la, unitate_tarif, tarif, multiplicator_fara_contract)
                       values ($1, '2025-01-01', 'tona', 541.37, 3) returning id`, [uatId])).rows[0].id;
  const profil = (await sql(`select id from profiluri_activitate where cod = 'magazin'`)).rows[0].id;

  punctA = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id, cod_caen) values ($1, 'Magazin', 'Str. 1', $2, $3, '4711') returning id`,
    [firmaA, uatId, profil])).rows[0].id);
  punctB = await ca(B, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id) values ($1, 'Birou', 'Str. 2', $2, $3) returning id`,
    [firmaB, uatId, profil])).rows[0].id);

  // operator cu acces doar la punctul A; consultant invitat
  for (const [email, rol] of [['operator@firma-a.ro', 'operator'], ['consultant@cabinet.ro', 'consultant']]) {
    const token = await ca(A, async (q) => (await q(
      `insert into invitatii (firma_id, email, rol, creat_de) values ($1, $2, $3, $4) returning token`, [firmaA, email, rol, A])).rows[0].token);
    await ca(rol === 'operator' ? opA : consA, (q) => q('select accepta_invitatie($1)', [token]));
  }
});

after(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${dbName} with (force)`);
  await admin?.end();
});

test('o firmă nu vede datele altei firme', async () => {
  const tabele = ['firme', 'puncte_lucru', 'apartenente', 'predari', 'contracte', 'documente', 'declaratii', 'estimari',
                  'valori_indicatori', 'persoane_firma', 'obligatii', 'decizii_impunere', 'plati', 'jurnal_modificari', 'ponderi_fractii', 'stocare_deseuri', 'evidenta_anexa1'];
  for (const t of tabele) {
    const col = t === 'firme' ? 'id' : 'firma_id';
    const n = await ca(B, async (q) => (await q(`select count(*)::int n from ${t} where ${col} = $1`, [firmaA])).rows[0].n);
    assert.equal(n, 0, `firma B vede ${t} din firma A`);
  }
});

test('o firmă nu poate scrie în altă firmă', async () => {
  await assert.rejects(ca(B, (q) => q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id) values ($1, 'x', 'x', $2)`, [firmaA, uatId])));
  await assert.rejects(ca(B, (q) => q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
     values ($1, $2, $3, '20 03 01', 10, current_date, 'aviz', 'X1')`, [firmaA, punctA, colector])));
  // punct din firma A sub firma B: trigerul refuză
  await assert.rejects(ca(B, (q) => q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
     values ($1, $2, $3, '20 03 01', 10, current_date, 'aviz', 'X2')`, [firmaB, punctA, colector])));
  const r = await ca(B, (q) => q(`update firme set denumire = 'furat' where id = $1`, [firmaA]));
  assert.equal(r.rowCount, 0);
});

test('utilizatorul nu își poate da singur rol sau acces', async () => {
  await assert.rejects(ca(B, (q) => q(
    `insert into apartenente (utilizator_id, firma_id, rol) values ($1, $2, 'admin_firma')`, [B, firmaA])));
  await assert.rejects(ca(opA, (q) => q(`update apartenente set rol = 'admin_firma' where utilizator_id = $1`, [opA])));
  const r = await ca(B, (q) => q(`update utilizatori set este_admin_platforma = true where id = $1 returning id`, [B]))
    .catch(() => ({ rowCount: 0 }));
  assert.equal(r.rowCount, 0);
  await assert.rejects(ca(A, (q) => q(`update firme set stare_abonament = 'activ', abonament_pana_la = '2099-01-01' where id = $1`, [firmaA])));
});

test('operatorul vede doar punctele alocate și nu vede declarațiile', async () => {
  const ap = (await sql(`select id from apartenente where utilizator_id = $1`, [opA])).rows[0].id;
  const punct2 = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id) values ($1, 'Depozit', 'Str. 3', $2) returning id`, [firmaA, uatId])).rows[0].id);
  await ca(A, (q) => q('select seteaza_puncte_operator($1, $2)', [ap, [punctA]]));
  const puncte = await ca(opA, async (q) => (await q('select id from puncte_lucru')).rows.map((r) => r.id));
  assert.deepEqual(puncte, [punctA]);
  assert.ok(!puncte.includes(punct2));
  const n = await ca(opA, async (q) => (await q('select count(*)::int n from valori_indicatori')).rows[0].n);
  assert.equal(n, 0);
});

test('același document de predare nu intră de două ori, nici la firme diferite', async () => {
  const ins = (uid, firma, punct, nr) => ca(uid, (q) => q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
     values ($1, $2, $3, '15 01 01', 50, current_date, 'aviz', $4) returning destinatie, anexa3_numar`, [firma, punct, colector, nr]));
  const r = await ins(A, firmaA, punctA, 'AV-100');
  assert.equal(r.rows[0].destinatie, 'reciclare');
  assert.equal(r.rows[0].anexa3_numar, 1);
  await assert.rejects(ins(B, firmaB, punctB, 'av-100'));
  const folosit = await ca(B, async (q) => (await q(`select document_deja_folosit($1, 'aviz', 'AV-100', '15 01 01') x`, [colector])).rows[0].x);
  assert.equal(folosit, true);
});

test('fără autorizație valabilă predarea rămâne la rezidual', async () => {
  const r = await ca(A, (q) => q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
     values ($1, $2, $3, '15 01 07', 20, current_date, 'aviz', 'AV-200') returning destinatie, avertisment`, [firmaA, punctA, colector]));
  assert.equal(r.rows[0].destinatie, 'rezidual');
  assert.match(r.rows[0].avertisment, /autorizație/);
});

test('luna închisă se corectează doar cu motiv, iar jurnalul nu se poate șterge', async () => {
  const id = await ca(A, async (q) => (await q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
     values ($1, $2, $3, '20 03 01', 30, date_trunc('month', current_date)::date, 'bon', 'B-1') returning id`, [firmaA, punctA, colector])).rows[0].id);
  await ca(A, (q) => q('select inchide_luna($1, current_date)', [punctA]));
  await assert.rejects(ca(A, (q) => q('update predari set cantitate_kg = 1 where id = $1', [id])));
  await assert.rejects(ca(A, (q) => q(`select corecteaza_predare($1, 25, '')`, [id])));
  await ca(A, (q) => q(`select corecteaza_predare($1, 25, 'cântar recalibrat')`, [id]));
  const j = await ca(A, async (q) => (await q(`select motiv from jurnal_modificari where rand_id = $1 and operatie = 'UPDATE'`, [id])).rows);
  assert.equal(j[0].motiv, 'cântar recalibrat');
  await assert.rejects(sql('delete from jurnal_modificari'));
});

test('estimarea din norme; scăderea indicatorilor trece doar cu dovadă, fără aprobare', async () => {
  const ind = async (cod) => (await sql('select id from indicatori where cod = $1', [cod])).rows[0].id;
  const [mp10, ang] = [await ind('mp10'), await ind('angajat')];
  // magazin 50 m² (5 × 10 m²) + 2 angajați, 365 zile: (5×1,80 + 2×0,22) × 365 = 3445,6 kg
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values
    ($1, $2, 2025, $3, 5), ($1, $2, 2025, $4, 2)`, [firmaA, punctA, mp10, ang]));
  const id1 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  const e1 = (await sql('select * from estimari where id = $1', [id1])).rows[0];
  assert.equal(Number(e1.total_kg), 3445.6);
  // fără contract cu operatorul: 3,4456 t × 541,37 × 3
  assert.equal(Number(e1.suma), Math.round(3.4456 * 541.37 * 3 * 100) / 100);
  assert.equal(e1.stare, 'valida');

  // 2026: firma scade la 1 angajat și 2 × 10 m², fără dovezi → declarația e blocată
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values
    ($1, $2, 2026, $3, 2), ($1, $2, 2026, $4, 1)`, [firmaA, punctA, mp10, ang]));
  const e2 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2026) id', [punctA])).rows[0].id);
  assert.equal((await sql('select stare from estimari where id = $1', [e2])).rows[0].stare, 'lipsa_dovada');
  await assert.rejects(ca(A, (q) => q('select genereaza_declaratie($1)', [e2])), /dovada/);
  // cu documentele încărcate, trece automat
  const doc = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'revisal', 'x/revisal', 'h-revisal', $2) returning id`, [firmaA, A])).rows[0].id;
  await sql('update valori_indicatori set document_id = $1 where punct_lucru_id = $2 and an = 2026', [doc, punctA]);
  const e3 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2026) id', [punctA])).rows[0].id);
  const decl = await ca(A, async (q) => (await q('select genereaza_declaratie($1) id', [e3])).rows[0].id);
  assert.ok(decl);
  // firma nu poate scrie direct în estimari
  await assert.rejects(ca(A, (q) => q(`update estimari set total_kg = 1 where id = $1`, [e2])));
});

test('declarația depusă intră direct în registru (predări lunare), iar decizia cere motiv la diferență', async () => {
  await ca(A, (q) => q(`insert into contracte (firma_id, colector_id, tip, numar, data) values ($1, $2, 'operator_uat', 'C-1', '2025-01-01')`, [firmaA, colector]));
  // Cu contract și fără taxă pentru firmele cu contract: nu e nevoie de declarație.
  const e0 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  await assert.rejects(ca(A, (q) => q('select genereaza_declaratie($1)', [e0])), /nu e necesară/);
  await sql('update sabloane_uat set se_aplica_firmelor_cu_contract = true where id = $1', [sablon]);
  const e = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  const d = await ca(A, async (q) => (await q('select genereaza_declaratie($1) id', [e])).rows[0].id);
  // firma nu mai poate modifica direct declarația
  await assert.rejects(ca(A, (q) => q(`update declaratii set suma = 1 where id = $1`, [d])));
  const scan = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'dovada_depunere', 'x/scan', 'h-scan', $2) returning id`, [firmaA, A])).rows[0].id;
  // Platforma nu confirmă plăți (Cristi, 16.12.2026): marcată ca depusă, declarația intră direct în registru
  const conf = await ca(A, async (q) => (await q(`select marcheaza_depusa($1, '123', '2025-02-01', $2) c`, [d, scan])).rows[0].c);
  assert.equal(conf, true);
  // plata cu dovadă rămâne doar ca arhivă
  const chit = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'dovada_plata', 'x/op', 'h-op', $2) returning id`, [firmaA, A])).rows[0].id;
  await ca(A, (q) => q(`insert into plati (firma_id, declaratie_id, data, suma, document_id) values ($1, $2, '2025-02-02', 10, $3)`, [firmaA, d, chit]));
  assert.ok((await sql('select confirmata_la from declaratii where id = $1', [d])).rows[0].confirmata_la);
  const n = (await sql(`select count(*)::int n from predari where declaratie_id = $1`, [d])).rows[0].n;
  assert.equal(n, 12);
  const c = await ca(opA, async (q) => (await q(`select confirma_luna($1, '2025-03-01') n`, [punctA])).rows[0].n);
  assert.equal(c, 1);
  const suma = Number((await sql('select suma from declaratii where id = $1', [d])).rows[0].suma);
  // UAT-ul poate impune diferit (Cristi, 16.12.2026): platforma înregistrează decizia, fără motiv obligatoriu.
  // Cantitățile impuse (m³/an pe fracție) înlocuiesc în registru cantitățile declarate, proporțional pe luni.
  const kgDecl = Number((await sql(`select sum(cantitate_kg) s from predari where declaratie_id = $1 and cod_deseu = '20 03 01'`, [d])).rows[0].s);
  const z = (await ca(A, async (q) => (await q(
    `insert into decizii_impunere (firma_id, declaratie_id, uat_id, numar, data, perioada, suma, reziduale_mc) values ($1, $2, $3, 'D1', '2025-03-01', '2025', $4, 10) returning *`,
    [firmaA, d, uatId, suma + 100])).rows[0]));
  assert.equal(Number(z.diferenta_fata_de_declaratie), 100);
  const kgImpus = Number((await sql(`select sum(cantitate_kg) s from predari where declaratie_id = $1 and cod_deseu = '20 03 01' and confirmat_la is null`, [d])).rows[0].s);
  const kgConf = Number((await sql(`select sum(cantitate_kg) s from predari where declaratie_id = $1 and cod_deseu = '20 03 01' and confirmat_la is not null`, [d])).rows[0].s || 0);
  assert.ok(kgDecl > 0);
  // 10 m³ × densitatea UAT, pe lunile neconfirmate de operator (11 din 12)
  // 10 m³ × 350 kg/m³ = 3.500 kg pe an; lunile neconfirmate de operator (11) primesc câte 3.500 / 12, luna confirmată rămâne
  assert.ok(Math.abs(kgImpus - 3500 * 11 / 12) < 0.1, `${kgImpus}`);
  assert.ok(kgConf > 0);
  // după decizie, valorile depuse rămân doar în arhivă: suma și lunile declarației sunt cele aprobate
  const reg = (await sql(`select datorat from registru_anual where declaratie_id = $1`, [d])).rows[0];
  assert.equal(Number(reg.datorat), suma + 100);
  const dd = (await sql(`select suma, suma_depusa, luni from declaratii where id = $1`, [d])).rows[0];
  assert.equal(Number(dd.suma), suma + 100);
  assert.equal(Number(dd.suma_depusa), suma);
  assert.ok(Math.abs(dd.luni.reziduale.kg.reduce((a, x) => a + Number(x), 0) - 3500) < 0.1);
});

test('codul cu contract separat nu intră în declarație', async () => {
  await ca(A, (q) => q(`insert into contracte (firma_id, colector_id, tip, coduri_deseuri, numar, data)
    values ($1, $2, 'colector_separat', '{15 01 01}', 'CS-1', '2025-01-01')`, [firmaA, colector]));
  const id = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  const e = (await sql('select detaliu from estimari where id = $1', [id])).rows[0];
  assert.deepEqual(e.detaliu.coduri_contract_separat, ['15 01 01']);
});

test('firma adaugă singură colectorul, fără validare; autorizația se verifică automat', async () => {
  const id = await ca(A, async (q) => (await q(
    `select adauga_colector($1, 'RO 99887766', 'Colector Nou SRL', 'AUT-9', current_date + 100, '{15 01 01}', null) id`, [firmaA])).rows[0].id);
  const id2 = await ca(B, async (q) => (await q(
    `select adauga_colector($1, '99887766', 'Alt nume', 'AUT-9', current_date + 100, '{15 01 01}', null) id`, [firmaB])).rows[0].id);
  assert.equal(id, id2);
  const n = (await sql('select count(*)::int n from autorizatii_colectori where colector_id = $1', [id])).rows[0].n;
  assert.equal(n, 1);
  const ok = (await sql(`select (autorizatie_valabila($1, '15 01 01', current_date)).id is not null v`, [id])).rows[0].v;
  assert.equal(ok, true);
  await assert.rejects(ca(A, (q) => q(`select adauga_colector($1, 'abc', 'X', null, null, '{}', null)`, [firmaA])));
});

test('Murfatlar 2027: declarația pe 3 categorii de tomberoane, cu preț după volum și densitate', async () => {
  const murfatlar = (await sql(`select id from uat where denumire = 'Murfatlar'`)).rows[0].id;
  const profil = (await sql(`select id from profiluri_activitate where cod = 'magazin'`)).rows[0].id;
  const ang = (await sql(`select id from indicatori where cod = 'angajat'`)).rows[0].id;
  const punct = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id, tomberon_reziduale_l, tomberon_reciclabile_l)
     values ($1, 'Murfatlar', 'Str. 3', $2, $3, 240, 1100) returning id`, [firmaA, murfatlar, profil])).rows[0].id);
  // 10 angajați × 0,22 kg/zi × 365 = 803 kg
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values ($1, $2, 2027, $3, 10)`,
    [firmaA, punct, ang]));
  // 100 kg reciclabile și 70 kg biodegradabile predate documentat în 2027 (data e în viitor față de azi: se ocolesc trigerele doar în test)
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`set local session_replication_role = replica`);
    await c.query(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, destinatie)
      values ($1, $2, $3, '15 01 02', 100, '2027-03-10', 'aviz', 'M-1', 'reciclare')`, [firmaA, punct, colector]);
    await c.query(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, destinatie)
      values ($1, $2, $3, '20 01 08', 70, '2027-03-10', 'aviz', 'M-2', 'rezidual')`, [firmaA, punct, colector]);
    await c.query('commit');
  } finally { c.release(); }
  const id = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2027) id', [punct])).rows[0].id);
  const e = (await sql('select * from estimari where id = $1', [id])).rows[0];
  const cat = Object.fromEntries(e.detaliu.categorii.map((c) => [c.categorie, c]));
  assert.equal(e.unitate, 'm3');
  assert.equal(Number(cat.reziduale.tarif_lei_m3), 269);
  assert.equal(Number(cat.reciclabile.tarif_lei_m3), 310.52);
  // fracțiile din normă, după compoziția PJGD Constanța (urban): reciclabile 30,77 %, bio 59,25 %, reziduale 9,98 %;
  // predările documentate (100 kg reciclabile, 70 kg bio) sunt sub partea din normă, deci nu schimbă nimic.
  assert.equal(Number(cat.reciclabile.kg), 247.08);
  assert.equal(Number(cat.biodegradabile.kg), 475.78);
  assert.equal(Number(cat.reziduale.kg), 80.14);
  assert.equal(Number(cat.reciclabile.kg_documentat), 100);
  assert.equal(Number(e.total_kg), 803);
  assert.equal(Number(cat.biodegradabile.tarif_lei_m3), 269);
  assert.equal(Number(cat.biodegradabile.densitate_kg_m3), 350);
  assert.equal(Number(cat.reziduale.pret_tomberon), 64.56);
  assert.equal(Number(cat.reziduale.kg_pe_tomberon), 84);
  assert.equal(Number(cat.reziduale.densitate_kg_m3), 350);
  assert.equal(Number(cat.reciclabile.densitate_kg_m3), 150);
  // reciclabile: 100 kg / 150 kg/m³; container 1100 l = 1,1 × 310,52 lei
  assert.equal(Number(cat.reciclabile.pret_tomberon), 341.57);
  // firma are contract cu operatorul: multiplicator 1, iar tarifele se trec oricum în declarație
  const r2 = (x) => Math.round(x * 100) / 100;
  const asteptat = r2(803 * 0.0998 / 350 * 269) + r2(803 * 0.3077 / 150 * 310.52) + r2(803 * 0.5925 / 350 * 269);
  assert.equal(Number(e.suma), Math.round(asteptat * 100) / 100);
  // 2026: tarifele și densitățile din 2026 (bio 450 kg/m³, 138,56 lei/m³)
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values ($1, $2, 2026, $3, 10)`,
    [firmaA, punct, ang]));
  const id26 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2026) id', [punct])).rows[0].id);
  const c26 = Object.fromEntries((await sql('select detaliu from estimari where id = $1', [id26])).rows[0].detaliu.categorii.map((c) => [c.categorie, c]));
  assert.equal(Number(c26.reziduale.tarif_lei_m3), 117.65);
  assert.equal(Number(c26.reciclabile.tarif_lei_m3), 75.02);
  assert.equal(Number(c26.biodegradabile.tarif_lei_m3), 138.56);
  assert.equal(Number(c26.biodegradabile.densitate_kg_m3), 450);
  // 2025 nu are reguli pentru Murfatlar
  await assert.rejects(ca(A, (q) => q('select calculeaza_estimare($1, 2025)', [punct])), /regulile UAT/);
});

test('Declarație de impunere rectificativă: diferențe pe fracții, dovezi, confirmare, registru și pondere', async () => {
  const murfatlar = (await sql(`select id from uat where denumire = 'Murfatlar'`)).rows[0].id;
  const profil = (await sql(`select id from profiluri_activitate where cod = 'birou'`)).rows[0].id;
  const ang = (await sql(`select id from indicatori where cod = 'angajat'`)).rows[0].id;
  const doc = async (h) => (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'x', $2, $2, $3) returning id`, [firmaA, h, A])).rows[0].id;
  const punct = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id) values ($1, 'Birou Murfatlar', 'Str. 9', $2, $3) returning id`,
    [firmaA, murfatlar, profil])).rows[0].id);
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values ($1, $2, 2027, $3, 10)`, [firmaA, punct, ang]));
  const calc = async () => ca(A, async (q) => (await q('select calculeaza_estimare($1, 2027) id', [punct])).rows[0].id);
  const gen = async (e, deLa = null) => ca(A, async (q) => (await q('select genereaza_declaratie($1, $2) id', [e, deLa])).rows[0].id);

  // inițiala: depusă, scan înregistrat + plată cu dovadă → confirmată, registrul se completează pe 3 fracții
  const d1 = await gen(await calc());
  assert.equal((await sql('select tip from declaratii where id = $1', [d1])).rows[0].tip, 'initiala');
  await ca(A, async (q) => q(`select marcheaza_depusa($1, 'SPIT-100', '2026-12-10', $2)`, [d1, await doc('scan-1')]));
  await assert.rejects(ca(A, (q) => q(`select marcheaza_depusa($1, 'SPIT-101', '2026-12-10', null)`, [d1])), /deja depusă/);
  await ca(A, async (q) => q(`insert into plati (firma_id, declaratie_id, data, suma, document_id) values ($1, $2, '2026-12-11', 100, $3)`, [firmaA, d1, await doc('op-1')]));
  const coduri = (await sql(`select cod_deseu, count(*)::int n from predari where declaratie_id = $1 group by 1 order by 1`, [d1])).rows;
  assert.deepEqual(coduri, [{ cod_deseu: '15 01 06', n: 12 }, { cod_deseu: '20 01 08', n: 12 }, { cod_deseu: '20 03 01', n: 12 }]);
  const pond = (await sql('select * from ponderi_fractii where declaratie_id = $1', [d1])).rows[0];
  assert.deepEqual([Number(pond.reciclabile), Number(pond.biodegradabile), Number(pond.reziduale)], [30.77, 59.25, 9.98]);

  // nimic schimbat: nu e nevoie de rectificativă; rectificativa cere luna de la care se aplică
  await assert.rejects(gen(await calc()), /luna/);
  await assert.rejects(gen(await calc(), '2027-07-01'), /Nu s-a schimbat nimic/);

  // pe minus din iulie: 10 → 6 angajați fără document nou → blocată; cu REVISAL nou → rectificativă
  await ca(A, (q) => q(`update valori_indicatori set valoare = 6 where punct_lucru_id = $1 and an = 2027`, [punct]));
  await assert.rejects(gen(await calc(), '2027-07-15'), /dovada/);
  const revisal = await doc('revisal-6');
  await ca(A, (q) => q(`update valori_indicatori set document_id = $2 where punct_lucru_id = $1 and an = 2027`, [punct, revisal]));
  const d2 = await gen(await calc(), '2027-07-15');
  const r = (await sql('select * from declaratii where id = $1', [d2])).rows[0];
  assert.equal(r.tip, 'rectificativa');
  assert.equal(r.versiune, 2);
  assert.equal(r.rectifica_id, d1);
  assert.equal(r.aplicabila_de_la.getMonth(), 6);
  // ianuarie–iunie ca în declarația anuală, iulie–decembrie cu 6 angajați: suma = jumătate din fiecare
  const s1 = Number((await sql('select suma from declaratii where id = $1', [d1])).rows[0].suma);
  assert.ok(Math.abs(Number(r.suma) - (s1 / 2 + s1 * 0.6 / 2)) < 0.05);
  assert.ok(Number(r.diferente.diferenta) < 0);
  assert.equal(r.diferente.fractii.length, 3);
  assert.ok(r.diferente.fractii.every((f) => Number(f.diferenta_lei) < 0));
  assert.deepEqual(r.diferente.modificari.map((m) => [m.indicator, Number(m.inainte), Number(m.acum)]), [['Angajați', 10, 6]]);
  await assert.rejects(ca(A, (q) => q(`select marcheaza_depusa($1, 'SPIT-200', '2026-12-01', null)`, [d2])), /înaintea/);
  await ca(A, (q) => q(`select marcheaza_depusa($1, 'SPIT-200', '2026-12-12', null)`, [d2]));
  // rectificativa e în registru de la depunere; scanul înregistrat și plata vin ulterior, ca arhivă
  assert.ok((await sql('select confirmata_la from declaratii where id = $1', [d2])).rows[0].confirmata_la);
  const ok = await ca(A, async (q) => (await q(`select ataseaza_confirmare_fiscala($1, $2) c`, [d2, await doc('scan-2')])).rows[0].c);
  assert.equal(ok, true);
  const z = await ca(A, async (q) => (await q(`insert into decizii_impunere (firma_id, declaratie_id, uat_id, numar, data, perioada, suma)
    values ($1, $2, $3, 'DZ-2', '2026-12-12', '2027', $4) returning id`, [firmaA, d2, murfatlar, r.suma])).rows[0].id);
  await ca(A, async (q) => q(`insert into plati (firma_id, decizie_id, data, suma, document_id) values ($1, $2, '2026-12-12', 10, $3)`, [firmaA, z, await doc('op-2')]));
  assert.ok((await sql('select confirmata_la from declaratii where id = $1', [d2])).rows[0].confirmata_la);
  // registrul pe 2027: ianuarie–iunie din declarația anuală, iulie–decembrie din rectificativă
  assert.equal((await sql(`select count(*)::int n from predari where declaratie_id = $1`, [d1])).rows[0].n, 18);
  assert.equal((await sql(`select count(*)::int n from predari where declaratie_id = $1 and extract(month from data) >= 7`, [d2])).rows[0].n, 18);
  // a doua rectificativă pe același an (din octombrie, 6 → 8 angajați, pe plus)
  await ca(A, (q) => q(`update valori_indicatori set valoare = 8 where punct_lucru_id = $1 and an = 2027`, [punct]));
  const d3 = await gen(await calc(), '2027-10-01');
  const r3 = (await sql('select * from declaratii where id = $1', [d3])).rows[0];
  assert.equal(r3.tip, 'rectificativa');
  assert.equal(r3.rectifica_id, d2);
  assert.ok(Number(r3.diferente.diferenta) > 0);

  // registrul anual: cât a produs pe fracții și cât a plătit (plățile cu dovadă ale anualei și rectificativei)
  const reg = (await sql('select * from registru_anual where punct_lucru_id = $1 and an = 2027', [punct])).rows[0];
  assert.equal(Number(reg.platit), 110);
  assert.equal(reg.declaratie_id, d2);
  assert.ok(Number(reg.reziduale_kg) > 0 && Number(reg.biodegradabile_kg) > 0);
  assert.ok(Math.abs(Number(reg.total_kg) - (Number(reg.reziduale_kg) + Number(reg.reciclabile_kg) + Number(reg.biodegradabile_kg))) < 0.01);
  assert.equal((await ca(B, async (q) => (await q('select count(*)::int n from registru_anual where punct_lucru_id = $1', [punct])).rows[0].n)), 0);
  // contract separat cu alt operator pentru un cod: predările lui intră în registru, pe contract și cod
  const ct = await ca(A, async (q) => (await q(`insert into contracte (firma_id, punct_lucru_id, colector_id, tip, coduri_deseuri, numar, data)
    values ($1, $2, $3, 'colector_separat', '{15 01 02}', 'CS-PL', '2026-12-01') returning id`, [firmaA, punct, colector])).rows[0].id);
  const cx = await db.connect();
  try {
    await cx.query('begin'); await cx.query('set local session_replication_role = replica');
    await cx.query(`insert into predari (firma_id, punct_lucru_id, colector_id, contract_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, destinatie)
      values ($1, $2, $3, $4, '15 01 02', 40, '2027-05-10', 'aviz', 'PL-1', 'reciclare')`, [firmaA, punct, colector, ct]);
    await cx.query('commit');
  } finally { cx.release(); }
  const rc = (await sql(`select * from registru_contracte where punct_lucru_id = $1 and an = 2027 and contract_id = $2`, [punct, ct])).rows;
  assert.deepEqual(rc.map((x) => [x.numar, x.cod_deseu, Number(x.cantitate_kg)]), [['CS-PL', '15 01 02', 40]]);
  const reg2 = (await sql('select * from registru_anual where punct_lucru_id = $1 and an = 2027', [punct])).rows[0];
  assert.equal(Number(reg2.contracte_separate_kg), 40);
  assert.ok(Math.abs(Number(reg2.uat_kg) + 40 - Number(reg2.total_kg)) < 0.01);
  assert.equal((await ca(B, async (q) => (await q('select count(*)::int n from registru_contracte where punct_lucru_id = $1', [punct])).rows[0].n)), 0);
  // pe plus în 2028: ponderea punctului vine din declarația confirmată
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values ($1, $2, 2028, $3, 12)`, [firmaA, punct, ang]));
  const e28 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2028) id', [punct])).rows[0].id);
  const c28 = (await sql('select detaliu from estimari where id = $1', [e28])).rows[0].detaliu.categorii;
  assert.ok(c28.every((c) => c.sursa_compozitie.startsWith('Ponderea punctului din declarația confirmată pe 2027')));
  // altă firmă nu poate confirma sau atașa la declarația firmei A
  await assert.rejects(ca(B, (q) => q(`select ataseaza_confirmare_fiscala($1, $2)`, [d2, revisal])));
});

test('densitățile implicite SMID ADI Dobrogea: reziduale 350, reciclabile 150, bio 450 kg/m³', async () => {
  const d = Object.fromEntries((await sql(`select fractie, kg_m3 from densitati`)).rows.map((r) => [r.fractie, Number(r.kg_m3)]));
  assert.equal(d['Reziduale, amestec'], 350);
  assert.equal(d['Reciclabile amestecate'], 150);
  assert.equal(d['Resturi alimentare'], 450);
});

test('evidența Anexa 1 (art. 48 OUG 92/2021): transport, destinație, operator, stocare; izolată pe firmă', async () => {
  await ca(A, (q) => q(
    `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, mijloc_transport)
     values ($1, $2, $3, '15 01 01', 30, '2026-02-10', 'aviz', 'AV-A1', 'AN')`, [firmaA, punctA, colector]));
  await ca(A, (q) => q(
    `insert into stocare_deseuri (firma_id, punct_lucru_id, cod_deseu, tip_stocare) values ($1, $2, '15 01 01', 'S')`, [firmaA, punctA]));
  const r = await ca(A, async (q) => (await q(
    `select * from evidenta_anexa1 where punct_lucru_id = $1 and luna = '2026-02-01' and cod_deseu = '15 01 01'`, [punctA])).rows[0]);
  assert.equal(Number(r.generat_kg), 30);
  assert.equal(Number(r.valorificat_kg), 30);
  assert.equal(Number(r.stoc_kg), 0);
  assert.equal(r.operatii_valorificare, 'R13');
  assert.equal(r.operatori_valorificare, 'Operator Test');
  assert.equal(r.mijloace_transport, 'AN');
  assert.equal(r.destinatii, 'Vr');
  assert.equal(r.tip_stocare, 'S');
  // cod invalid de transport sau stocare refuzat; altă firmă nu scrie stocarea firmei A
  await assert.rejects(ca(A, (q) => q(`update predari set mijloc_transport = 'XX' where numar_document = 'AV-A1'`)));
  await assert.rejects(ca(B, (q) => q(
    `insert into stocare_deseuri (firma_id, punct_lucru_id, cod_deseu) values ($1, $2, '20 03 01')`, [firmaA, punctA])));
  await assert.rejects(ca(B, (q) => q(
    `insert into stocare_deseuri (firma_id, punct_lucru_id, cod_deseu) values ($1, $2, '20 03 01')`, [firmaB, punctA])));
  for (const t of ['stocare_deseuri', 'evidenta_anexa1', 'predari_efective']) {
    const n = await ca(B, async (q) => (await q(`select count(*)::int n from ${t} where firma_id = $1`, [firmaA])).rows[0].n);
    assert.equal(n, 0, `firma B vede ${t} din firma A`);
  }
  const dest = (await sql(`select cod_destinatie('R1', 'reciclare') a, cod_destinatie('D10', 'rezidual') b, cod_destinatie(null, 'rezidual') c`)).rows[0];
  assert.deepEqual(dest, { a: 'Ve', b: 'I', c: 'DO' });
});

test('module activabile: DDD implicit, periculoase, dovezi anuale; verificări automate și izolare pe firmă', async () => {
  // DDD e activ implicit (privește orice firmă cu spații); celelalte se activează de firmă
  const m = (await ca(A, async (q) => (await q(`select modul_activ($1, 'ddd') d, modul_activ($1, 'risipa') r`, [firmaA])).rows[0]));
  assert.deepEqual(m, { d: true, r: false });
  await ca(A, (q) => q(`insert into module_firma (firma_id, modul, activ) values ($1, 'risipa', true)`, [firmaA]));
  assert.equal((await ca(A, async (q) => (await q(`select modul_activ($1, 'risipa') r`, [firmaA])).rows[0].r)), true);
  await assert.rejects(ca(B, (q) => q(`insert into module_firma (firma_id, modul, activ) values ($1, 'uleiuri', true)`, [firmaA])));

  const pv = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'proces_verbal_ddd', 'x/pv', 'h-pv', $2) returning id`, [firmaA, A])).rows[0].id;
  const ins = (lic, nr) => ca(A, (q) => q(
    `insert into lucrari_ddd (firma_id, punct_lucru_id, data, operatii, operator_denumire, operator_cui, licenta_anrsc, licenta_valabila_pana, numar_proces_verbal, document_id)
     values ($1, $2, '2026-03-10', '{dezinsectie,deratizare}', 'DDD Test SRL', '999', 'L-1', $3, $4, $5)`, [firmaA, punctA, lic, nr, pv]));
  // licența ANRSC expirată la data lucrării: refuzat
  await assert.rejects(ins('2026-01-01', 'PV-0'), /Licența ANRSC/);
  await ins('2027-12-31', 'PV-1');
  // același proces-verbal nu intră de două ori
  await assert.rejects(ins('2027-12-31', 'pv-1'));
  const sc = await ca(A, async (q) => (await q(`select operatie, urmatoarea::text u from ddd_scadente where punct_lucru_id = $1 order by operatie`, [punctA])).rows);
  assert.deepEqual(sc, [{ operatie: 'deratizare', u: '2026-09-10' }, { operatie: 'dezinsectie', u: '2026-06-10' }]);
  await ca(A, (q) => q(`update puncte_lucru set profil_alimentar = true where id = $1`, [punctA]));
  const sa = await ca(A, async (q) => (await q(`select operatie, urmatoarea::text u from ddd_scadente where punct_lucru_id = $1 order by operatie`, [punctA])).rows);
  assert.deepEqual(sa, [{ operatie: 'deratizare', u: '2026-06-10' }, { operatie: 'dezinsectie', u: '2026-04-10' }]);
  // firma B nu poate folosi documentul firmei A
  await assert.rejects(ca(B, (q) => q(
    `insert into lucrari_ddd (firma_id, punct_lucru_id, data, operatii, operator_denumire, operator_cui, licenta_anrsc, licenta_valabila_pana, numar_proces_verbal, document_id)
     values ($1, $2, '2026-03-10', '{deratizare}', 'X', '1', 'L', '2030-01-01', 'PV-B', $3)`, [firmaB, punctB, pv])));

  // deșeuri periculoase: caracterizare doar pe coduri cu *, formular de expediție numerotat, aprobare peste 1 t/an
  const bul = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'buletin_analiza', 'x/bul', 'h-bul', $2) returning id`, [firmaA, A])).rows[0].id;
  await assert.rejects(ca(A, (q) => q(
    `insert into caracterizari_deseuri (firma_id, punct_lucru_id, cod_deseu, data_analiza, laborator, numar_buletin, document_id)
     values ($1, $2, '15 01 01', '2026-01-05', 'Lab', 'B-0', $3)`, [firmaA, punctA, bul])), /periculoase/);
  for (const [kg, nr] of [[600, 'U-1'], [600, 'U-2']])
    await ca(A, (q) => q(
      `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
       values ($1, $2, $3, '13 02 08', $4, '2026-04-15', 'formular', $5)`, [firmaA, punctA, colector, kg, nr]));
  const nr = await ca(A, async (q) => (await q(`select expeditie_numar n from predari where cod_deseu = '13 02 08' order by numar_document`)).rows.map((r) => r.n));
  assert.deepEqual(nr, [1, 2]);
  let pa = await ca(A, async (q) => (await q(`select * from periculoase_an where firma_id = $1 and cod_deseu = '13 02 08'`, [firmaA])).rows[0]);
  assert.equal(pa.peste_1t, true);
  assert.equal(pa.caracterizat, false);
  assert.equal(Number(pa.fara_aprobare), 2);
  await ca(A, (q) => q(
    `insert into caracterizari_deseuri (firma_id, punct_lucru_id, cod_deseu, data_analiza, laborator, numar_buletin, document_id)
     values ($1, $2, '13 02 08', '2026-01-05', 'Lab', 'B-1', $3)`, [firmaA, punctA, bul]));
  const apr = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'aprobare_transport', 'x/apr', 'h-apr', $2) returning id`, [firmaA, A])).rows[0].id;
  // aprobarea e valabilă cel mult 2 ani
  await assert.rejects(ca(A, (q) => q(
    `insert into aprobari_transport (firma_id, destinatar, coduri_deseuri, numar, data_emiterii, valabil_pana_la, document_id)
     values ($1, 'Operator Test', '{13 02 08}', 'A-0', '2026-01-01', '2028-06-01', $2)`, [firmaA, apr])));
  await ca(A, (q) => q(
    `insert into aprobari_transport (firma_id, destinatar, coduri_deseuri, numar, data_emiterii, valabil_pana_la, document_id)
     values ($1, 'Operator Test', '{13 02 08}', 'A-1', '2026-01-01', '2027-12-31', $2)`, [firmaA, apr]));
  pa = await ca(A, async (q) => (await q(`select * from periculoase_an where firma_id = $1 and cod_deseu = '13 02 08'`, [firmaA])).rows[0]);
  assert.equal(pa.caracterizat, true);
  assert.equal(Number(pa.fara_aprobare), 0);

  // dovezi anuale (raport uleiuri, plan risipă, viză) și autorizația de mediu: doar cu document al firmei
  const rap = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'raport_uleiuri', 'x/rap', 'h-rap', $2) returning id`, [firmaA, A])).rows[0].id;
  await ca(A, (q) => q(`insert into documente_anuale (firma_id, tip, an, depus_la, document_id) values ($1, 'raport_uleiuri', 2025, '2026-04-20', $2)`, [firmaA, rap]));
  await assert.rejects(ca(A, (q) => q(`insert into documente_anuale (firma_id, tip, an, depus_la, document_id) values ($1, 'raport_uleiuri', 2025, '2026-04-21', $2)`, [firmaA, rap])));
  await assert.rejects(ca(B, (q) => q(`insert into documente_anuale (firma_id, tip, an, depus_la, document_id) values ($1, 'plan_risipa', 2025, '2026-03-01', $2)`, [firmaB, rap])));
  await ca(A, (q) => q(`insert into autorizatii_mediu (firma_id, punct_lucru_id, numar, data_emiterii, emitent, document_id) values ($1, $2, 'AM-7', '2024-05-20', 'APM Constanța', $3)`, [firmaA, punctA, rap]));
  // operatorul punctului nu gestionează modulele firmei
  await assert.rejects(ca(opA, (q) => q(`insert into module_firma (firma_id, modul, activ) values ($1, 'uleiuri', true)`, [firmaA])));
  for (const t of ['module_firma', 'lucrari_ddd', 'ddd_scadente', 'caracterizari_deseuri', 'aprobari_transport', 'periculoase_an', 'documente_anuale', 'autorizatii_mediu']) {
    const n = await ca(B, async (q) => (await q(`select count(*)::int n from ${t} where firma_id = $1`, [firmaA])).rows[0].n);
    assert.equal(n, 0, `firma B vede ${t} din firma A`);
  }
  // ANPM a devenit ANMAP
  const inst = (await sql(`select enum_range(null::institutie)::text r`)).rows[0].r;
  assert.ok(inst.includes('ANMAP') && !inst.includes('ANPM'));
});

test('deșeuri medicale: coduri 18, stocarea infecțioaselor din intervalul dintre predări, dovezi; izolat pe firmă', async () => {
  await ca(A, (q) => q(`insert into module_firma (firma_id, modul, activ) values ($1, 'medicale', true)`, [firmaA]));
  const n = (await sql(`select count(*)::int n from coduri_deseuri where cod like '18 02%'`)).rows[0].n;
  assert.ok(n >= 7);
  for (const [d, nr] of [['2026-05-01', 'M-1'], ['2026-05-03', 'M-2'], ['2026-05-12', 'M-3']])
    await ca(A, (q) => q(
      `insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
       values ($1, $2, $3, '18 01 03', 5, $4, 'formular', $5)`, [firmaA, punctA, colector, d, nr]));
  const z = await ca(A, async (q) => (await q(`select zile from medicale_stocare where punct_lucru_id = $1 order by data`, [punctA])).rows.map((r) => r.zile));
  assert.deepEqual(z, [2, 9]);
  const doc = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'plan_medicale', 'x/plm', 'h-plm', $2) returning id`, [firmaA, A])).rows[0].id;
  await ca(A, (q) => q(`insert into documente_anuale (firma_id, tip, an, depus_la, document_id) values ($1, 'plan_medicale', 2026, '2026-01-10', $2)`, [firmaA, doc]));
  await assert.rejects(ca(A, (q) => q(`insert into documente_anuale (firma_id, tip, an, depus_la, document_id) values ($1, 'alt_tip', 2026, '2026-01-10', $2)`, [firmaA, doc])));
  const v = await ca(B, async (q) => (await q(`select count(*)::int n from medicale_stocare where firma_id = $1`, [firmaA])).rows[0].n);
  assert.equal(v, 0);
});

test('asistent AI: cheia firmei e doar a ei; operatorul o folosește, dar nu o schimbă', async () => {
  await ca(A, (q) => q(`insert into chei_ai (firma_id, furnizor, cheie_criptata, ultimele4) values ($1, 'anthropic', 'v1:xx', 'abcd')`, [firmaA]));
  await assert.rejects(ca(opA, (q) => q(`update chei_ai set furnizor = 'openai' where firma_id = $1 returning 1`, [firmaA]).then((r) => { if (!r.rowCount) throw new Error('0'); })));
  await assert.rejects(ca(B, (q) => q(`insert into chei_ai (firma_id, furnizor, cheie_criptata, ultimele4) values ($1, 'openai', 'v1:yy', 'efgh')`, [firmaA])));
  const vede = await ca(B, async (q) => (await q(`select count(*)::int n from chei_ai where firma_id = $1`, [firmaA])).rows[0].n);
  assert.equal(vede, 0);
  const op = await ca(opA, async (q) => (await q(`select count(*)::int n from chei_ai where firma_id = $1`, [firmaA])).rows[0].n);
  assert.equal(op, 1);
  await ca(opA, (q) => q(`insert into utilizari_ai (firma_id, tip) values ($1, 'citire_document')`, [firmaA]));
  await assert.rejects(ca(B, (q) => q(`insert into utilizari_ai (firma_id, tip) values ($1, 'asistent')`, [firmaA])));
  assert.equal(await ca(A, async (q) => (await q(`select utilizari_ai_azi($1) n`, [firmaA])).rows[0].n), 1);
  assert.equal(await ca(B, async (q) => (await q(`select utilizari_ai_azi($1) n`, [firmaA])).rows[0].n), 0);
});

test('tarifele firmei pe tip de deșeu: introduse de firmă cu document, folosite în declarație; listă deschisă; izolate pe firmă', async () => {
  const murfatlar = (await sql(`select id from uat where denumire = 'Murfatlar'`)).rows[0].id;
  const profil = (await sql(`select id from profiluri_activitate where cod = 'magazin'`)).rows[0].id;
  const ang = (await sql(`select id from indicatori where cod = 'angajat'`)).rows[0].id;
  const punct = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id) values ($1, 'Murfatlar 2', 'Str. 9', $2, $3) returning id`,
    [firmaA, murfatlar, profil])).rows[0].id);
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare) values ($1, $2, 2027, $3, 10)`,
    [firmaA, punct, ang]));
  const doc = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'contract', 'x/tarif', 'h-tarif', $2) returning id`, [firmaA, A])).rows[0].id;
  const docB = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'contract', 'x/tarifB', 'h-tarifB', $2) returning id`, [firmaB, B])).rows[0].id;
  const ins = (q, firma, v) => q(
    `insert into tarife_firma (firma_id, punct_lucru_id, categorie, denumire, coduri_deseuri, unitate, tarif, densitate_kg_m3, valabil_de_la, sursa, document_id)
     values ($1, $2, $3, $4, coalesce($5, '{}'::text[]), $6, $7, $8, $9, $10, $11) returning id`,
    [firma, v.punct ?? null, v.categorie ?? null, v.denumire ?? null, v.coduri ?? null, v.unitate, v.tarif, v.densitate ?? null,
     v.de_la ?? '2027-01-01', 'Contract nr. 7/2027', v.doc === undefined ? doc : v.doc]);
  // reziduale: tariful punctului (300 lei/m³) bate tariful pe toată firma (999 lei/m³)
  await ca(A, (q) => ins(q, firmaA, { categorie: 'reziduale', unitate: 'm3', tarif: 999 }));
  await ca(A, (q) => ins(q, firmaA, { punct, categorie: 'reziduale', unitate: 'm3', tarif: 300 }));
  // reciclabile în lei/t; densitatea rămâne cea a fracției (150 kg/m³), firma nu o poate schimba
  await ca(A, (q) => ins(q, firmaA, { categorie: 'reciclabile', unitate: 'tona', tarif: 1000 }));
  await assert.rejects(ca(A, (q) => ins(q, firmaA, { categorie: 'reciclabile', unitate: 'm3', tarif: 50, densitate: 60 })));
  // alte tipuri de deșeu, pe care nu le preia operatorul de salubrizare: cu tariful și densitatea lor
  await ca(A, (q) => ins(q, firmaA, { denumire: 'Uleiuri uzate', coduri: ['20 01 25'], unitate: 'tona', tarif: 2000 }));
  await ca(A, (q) => ins(q, firmaA, { denumire: 'Lemn', coduri: ['20 01 38'], unitate: 'm3', tarif: 40, densitate: 200 }));
  // fără document, fără cod sau cu documentul altei firme: refuzat
  await assert.rejects(ca(A, (q) => ins(q, firmaA, { categorie: 'biodegradabile', unitate: 'm3', tarif: 10, doc: null })));
  await assert.rejects(ca(A, (q) => ins(q, firmaA, { denumire: 'Fără cod', unitate: 'tona', tarif: 10 })));
  await assert.rejects(ca(A, (q) => ins(q, firmaA, { categorie: 'biodegradabile', unitate: 'm3', tarif: 10, doc: docB })), /nu aparține firmei/);
  // izolare: B nu vede și nu scrie tarifele lui A; operatorul nu le vede
  await assert.rejects(ca(B, (q) => ins(q, firmaA, { categorie: 'biodegradabile', unitate: 'm3', tarif: 10, doc: docB })));
  assert.equal(await ca(B, async (q) => (await q(`select count(*)::int n from tarife_firma where firma_id = $1`, [firmaA])).rows[0].n), 0);
  assert.equal(await ca(opA, async (q) => (await q(`select count(*)::int n from tarife_firma`)).rows[0].n), 0);
  assert.equal(await ca(B, async (q) => (await q(`select count(*)::int n from costuri_tarife_firma($1, 2027)`, [firmaA])).rows[0].n), 0);

  const id = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2027) id', [punct])).rows[0].id);
  const e = (await sql('select * from estimari where id = $1', [id])).rows[0];
  const cat = Object.fromEntries(e.detaliu.categorii.map((c) => [c.categorie, c]));
  assert.equal(Number(cat.reziduale.tarif_lei_m3), 300);
  assert.match(cat.reziduale.sursa_tarif, /^Tariful firmei/);
  assert.equal(cat.reziduale.document_tarif_id, doc);
  assert.equal(Number(cat.reciclabile.densitate_kg_m3), 150);
  assert.equal(cat.reciclabile.unitate_tarif, 'tona');
  assert.equal(Number(cat.reciclabile.tarif_lei_m3), 150);
  // bio: firma nu are tarif separat, ia tariful rezidualelor al firmei (HAG 34: reziduale inclusiv bio); densitatea 2027: 350
  assert.equal(Number(cat.biodegradabile.tarif_lei_m3), 300);
  assert.equal(Number(cat.biodegradabile.densitate_kg_m3), 350);
  const r2 = (x) => Math.round(x * 100) / 100;
  assert.equal(Number(cat.reziduale.suma), r2(Number(cat.reziduale.kg) / 350 * 300));
  assert.equal(Number(cat.reciclabile.suma), r2(Number(cat.reciclabile.kg) / 1000 * 1000));
  // costul celuilalt tip: 50 kg predate documentat pe 20 01 25 × 2000 lei/t = 100 lei
  const c = await db.connect();
  try {
    await c.query('begin'); await c.query(`set local session_replication_role = replica`);
    await c.query(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, destinatie)
      values ($1, $2, $3, '20 01 25', 50, '2027-04-10', 'aviz', 'U-1', 'reciclare')`, [firmaA, punct, colector]);
    await c.query(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document, destinatie)
      values ($1, $2, $3, '20 01 38', 400, '2027-04-10', 'aviz', 'L-1', 'reciclare')`, [firmaA, punct, colector]);
    await c.query('commit');
  } finally { c.release(); }
  // lemn: 400 kg / 200 kg/m³ = 2 m³ × 40 lei = 80 lei
  const cost = await ca(A, async (q) => (await q(
    `select t.denumire, c.* from costuri_tarife_firma($1, 2027) c join tarife_firma t on t.id = c.tarif_id order by t.denumire`, [firmaA])).rows);
  assert.equal(cost.length, 2);
  assert.equal(Number(cost[0].suma), 80);
  assert.equal(Number(cost[0].cantitate), 2);
  assert.equal(Number(cost[1].kg), 50);
  assert.equal(Number(cost[1].suma), 100);
});

test('tomberoane bifate lunar: volum × containere × ridicări × tariful firmei; izolate pe firmă', async () => {
  const murfatlar = (await sql(`select id from uat where denumire = 'Murfatlar'`)).rows[0].id;
  const punct = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, profil_id) values ($1, 'Murfatlar 3', 'Str. 10', $2,
       (select id from profiluri_activitate where cod = 'magazin')) returning id`, [firmaA, murfatlar])).rows[0].id);
  await ca(A, (q) => q(`insert into valori_indicatori (firma_id, punct_lucru_id, an, indicator_id, valoare)
    values ($1, $2, 2027, (select id from indicatori where cod = 'angajat'), 10)`, [firmaA, punct]));
  const doc = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'factura', 'x/f', 'h-f', $2) returning id`, [firmaA, A])).rows[0].id;
  const tarif = (q, v) => q(`insert into tarife_firma (firma_id, categorie, denumire, coduri_deseuri, unitate, tarif, densitate_kg_m3, valabil_de_la, valabil_pana_la, sursa, document_id)
    values ($1, $2, $3, coalesce($4, '{}'::text[]), $5, $6, $7, '2027-01-01', $8, 'Factura 1', $9) returning id`,
    [firmaA, v.categorie ?? null, v.denumire ?? null, v.coduri ?? null, v.unitate, v.tarif, v.densitate ?? null, v.pana ?? null, doc]);
  const rez = await ca(A, async (q) => (await tarif(q, { categorie: 'reziduale', unitate: 'm3', tarif: 269, pana: '2027-06-30' })).rows[0].id);
  const rec = await ca(A, async (q) => (await tarif(q, { categorie: 'reciclabile', unitate: 'tona', tarif: 1000 })).rows[0].id);
  const ins = (q, firma, t, luna = '2027-03-01') => q(
    `insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, volum_l, nr_containere, frecventa, nr_ridicari)
     values ($1, $2, $3, $4, 240, 2, 'de 2 ori pe săptămână', 9) returning *`, [firma, punct, luna, t]);
  // 240 l × 2 × 9 = 4,32 m³ × 269 lei = 1162,08 lei; 4,32 × 350 kg/m³ = 1512 kg
  const r = await ca(A, async (q) => (await ins(q, firmaA, rez)).rows[0]);
  assert.equal(Number(r.mc), 4.32);
  assert.equal(Number(r.valoare), 1162.08);
  assert.equal(Number(r.kg), 1512);
  // lei/t: 4,32 m³ × 150 kg/m³ = 648 kg × 1000 lei/t = 648 lei
  const r2 = await ca(A, async (q) => (await ins(q, firmaA, rec)).rows[0]);
  assert.equal(Number(r2.densitate_kg_m3), 150);
  assert.equal(Number(r2.valoare), 648);
  // corelarea cu specificul activității: norma lunară pe fracție (803 kg/an după indicatori) e un minim
  await ca(A, (q) => q('select calculeaza_estimare($1, 2027)', [punct]));
  const cor = Object.fromEntries((await ca(A, async (q) => (await q(`select * from corelare_tomberoane($1, '2027-03-01')`, [firmaA])).rows))
    .filter((x) => x.punct_lucru_id === punct).map((x) => [x.categorie, x]));
  assert.equal(Number(cor.reziduale.kg_norma_luna), 6.68);
  assert.equal(cor.reziduale.sub_norma, false);
  assert.equal(Number(cor.biodegradabile.kg_bifat), 0);
  assert.equal(cor.biodegradabile.sub_norma, true);
  // separare incorectă constatată: de 2 ori tariful (269 → 538 lei/m³)
  const r3 = await ca(A, async (q) => (await q(
    `insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, volum_l, nr_containere, frecventa, nr_ridicari, separare_incorecta)
     values ($1, $2, '2027-04-01', $3, 1100, 1, 'o dată pe săptămână', 4, true) returning *`, [firmaA, punct, rez])).rows[0]);
  assert.equal(Number(r3.valoare_separare_corecta), 1183.6);
  assert.equal(Number(r3.valoare), 2367.2);
  // biodeșeu colectat separat, plătit cu tariful rezidualelor
  const r4 = await ca(A, async (q) => (await q(
    `insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, fractie, volum_l, nr_containere, frecventa, nr_ridicari)
     values ($1, $2, '2027-04-01', $3, 'biodegradabile', 240, 1, 'o dată pe săptămână', 4) returning *`, [firmaA, punct, rez])).rows[0]);
  assert.equal(Number(r4.densitate_kg_m3), 350);
  assert.equal(Number(r4.valoare), Math.round(0.96 * 269 * 100) / 100);
  await assert.rejects(ca(A, (q) => q(
    `insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, fractie, volum_l, nr_containere, frecventa, nr_ridicari)
     values ($1, $2, '2027-04-01', $3, 'biodegradabile', 240, 1, 'x', 4)`, [firmaA, punct, rec])), /nu e al acestei fracții/);
  // ca în calculatorul Murfatlar 2026: 240 l reciclabile la 75,02 lei/m³ = 18,00 lei pe golire × 2,15 ridicări (la 2 săptămâni)
  const rec26 = await ca(A, async (q) => (await q(`insert into tarife_firma (firma_id, categorie, unitate, tarif, valabil_de_la, valabil_pana_la, sursa, document_id)
    values ($1, 'reciclabile', 'm3', 75.02, '2026-01-01', '2026-12-31', 'HCL 98/2026', $2) returning id`, [firmaA, doc])).rows[0].id);
  const r5 = await ca(A, async (q) => (await q(
    `insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, volum_l, nr_containere, frecventa, nr_ridicari)
     values ($1, $2, '2026-05-01', $3, 240, 1, 'La 2 săptămâni', 2.15) returning *`, [firmaA, punct, rec26])).rows[0]);
  assert.equal(Number(r5.valoare), 38.7);
  // tariful expirat în luna aleasă: refuzat
  await assert.rejects(ca(A, (q) => ins(q, firmaA, rez, '2027-08-01')), /nu e valabil/);
  // izolare: B nu scrie la A și nu vede; operatorul nu vede valorile în lei
  await assert.rejects(ca(B, (q) => ins(q, firmaA, rez)));
  assert.equal(await ca(B, async (q) => (await q(`select count(*)::int n from tomberoane_lunare`)).rows[0].n), 0);
  assert.equal(await ca(opA, async (q) => (await q(`select count(*)::int n from tomberoane_lunare`)).rows[0].n), 0);
});

test('încadrarea pe activitate și clasă de mărime (Anexa 5 ADI): volum de referință pe lună', async () => {
  const p = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, activitate_adi, valoare_activitate) values ($1, 'Restaurant', 'Str. 11', $2, 'restaurant', 20) returning id`,
    [firmaA, uatId])).rows[0].id);
  const ref = async () => (await ca(A, async (q) => (await q('select * from referinta_punct($1)', [p])).rows[0]));
  // 20 de mese: clasa mijlocie (10–30), 0,24 × 2 × 30,31 = 14,5488 m³/lună rezidual; reciclabile 0,24 × 1 × 3,2 = 0,768
  let r = await ref();
  assert.equal(r.clasa, 'mijlocie');
  assert.equal(Number(r.rez_mc), 14.5488);
  assert.equal(Number(r.rec_mc), 0.768);
  // 45 de mese: clasa mare (peste 30), × 45/30
  await ca(A, (q) => q(`update puncte_lucru set valoare_activitate = 45 where id = $1`, [p]));
  r = await ref();
  assert.equal(r.clasa, 'mare');
  assert.equal(Number(r.rez_mc), Math.round(0.24 * 3 * 30.31 * 1.5 * 10000) / 10000);
  // comerț: clasa după oameni, nu după mp: 10 angajați = mijlocie; 30 angajați = mare
  await ca(A, (q) => q(`update puncte_lucru set activitate_adi = 'comert_amanunt', nr_angajati = 10 where id = $1`, [p]));
  assert.equal((await ref()).clasa, 'mijlocie');
  await ca(A, (q) => q(`update puncte_lucru set nr_angajati = 30 where id = $1`, [p]));
  assert.equal((await ref()).cod, '7.3');
  // service auto: peste 10 angajați, proporțional cu angajații: 25 angajați = 14.2 × 2,5
  await ca(A, (q) => q(`update puncte_lucru set activitate_adi = 'service_auto', nr_angajati = 25 where id = $1`, [p]));
  r = await ref();
  assert.equal(r.cod, '14.2');
  assert.equal(Number(r.factor), 2.5);
  // catering după porții pe zi: 200 porții = mijlocie, volumele restaurantului mijlociu
  await ca(A, (q) => q(`update puncte_lucru set activitate_adi = 'catering', valoare_activitate = 200 where id = $1`, [p]));
  r = await ref();
  assert.equal(r.cod, 'CAT.2');
  assert.equal(Number(r.rez_mc), 14.5488);
  // alte activități: peste 20 de angajați (producție, cercetare, unități militare) = clasa mare 11.3, 1,1 × 4 × 4,33
  await ca(A, (q) => q(`update puncte_lucru set activitate_adi = 'birou', nr_angajati = 120 where id = $1`, [p]));
  r = await ref();
  assert.equal(r.cod, '11.3');
  assert.equal(Number(r.rez_mc), 19.052);
  await assert.rejects(ca(A, (q) => q(`update puncte_lucru set activitate_adi = 'inexistenta' where id = $1`, [p])), /necunoscută/);
  // încadrare automată după CAEN: 5621 (catering) → catering; 4782 are alt sens în Rev.2 și Rev.3 → firma alege
  const pc = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, cod_caen) values ($1, 'Catering', 'Str. 12', $2, '5621') returning id, activitate_adi`,
    [firmaA, uatId])).rows[0]);
  assert.equal(pc.activitate_adi, 'catering');
  // codul CAEN schimbat, activitatea nealeasă de firmă: se reîncadrează (Rev.3 9531 = service auto)
  assert.equal((await ca(A, async (q) => (await q(`update puncte_lucru set cod_caen = '9531' where id = $1 returning activitate_adi`, [pc.id])).rows[0])).activitate_adi, 'service_auto');
  // firma alege altă activitate pentru același cod: rămâne alegerea ei
  assert.equal((await ca(A, async (q) => (await q(`update puncte_lucru set activitate_adi = 'piese_auto' where id = $1 returning activitate_adi`, [pc.id])).rows[0])).activitate_adi, 'piese_auto');
  const amb = await ca(A, async (q) => (await q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id, cod_caen) values ($1, 'Magazin auto', 'Str. 13', $2, '4782') returning activitate_adi`,
    [firmaA, uatId])).rows[0]);
  assert.equal(amb.activitate_adi, null);
  assert.equal(await ca(A, async (q) => (await q(`select activitate_din_caen('6210') a`)).rows[0].a), 'birou');
  assert.equal(await ca(A, async (q) => (await q(`select count(*)::int n from caen_activitate where principal`)).rows[0].n), 1266);
  // izolare: B nu vede punctul lui A, deci nici referința
  assert.equal((await ca(B, async (q) => (await q('select * from referinta_punct($1)', [p])).rows)).length, 0);
});

test('abonamentul expirat lasă doar citirea', async () => {
  await sql(`update firme set stare_abonament = 'expirat' where id = $1`, [firmaB]);
  await assert.rejects(ca(B, (q) => q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id) values ($1, 'x', 'x', $2)`, [firmaB, uatId])));
  const n = await ca(B, async (q) => (await q('select count(*)::int n from puncte_lucru')).rows[0].n);
  assert.equal(n, 1);
});

test('registrul: predat = maximul dintre cantitatea declarată și predările cu document (Cristi, 16.12.2026)', async () => {
  const efectiv = async () => (await sql(
    `select coalesce(sum(cantitate_kg), 0)::float n, count(*) filter (where sursa = 'declaratie')::int d from predari_efective
     where punct_lucru_id = $1 and cod_deseu = '20 03 01' and date_trunc('month', data) = '2019-03-01'`, [punctA])).rows[0];
  const dec = (await sql(`select id from declaratii where punct_lucru_id = $1 limit 1`, [punctA])).rows[0].id;
  await sql(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, sursa, declaratie_id)
             values ($1, $2, $3, '20 03 01', 100, '2019-03-31', 'declaratie', $4)`, [firmaA, punctA, colector, dec]);
  assert.deepEqual(await efectiv(), { n: 100, d: 1 });
  // a predat 60 kg cu document: tot 100 (declarația acoperă), documentul rămâne în evidență
  await ca(A, (q) => q(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
                        values ($1, $2, $3, '20 03 01', 60, '2019-03-10', 'aviz', 'REG-1')`, [firmaA, punctA, colector]));
  assert.deepEqual(await efectiv(), { n: 100, d: 1 });
  // încă 70 kg cu document: 130 > 100 declarat, deci se ia cantitatea din documente
  await ca(A, (q) => q(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
                        values ($1, $2, $3, '20 03 01', 70, '2019-03-20', 'aviz', 'REG-2')`, [firmaA, punctA, colector]));
  assert.deepEqual(await efectiv(), { n: 130, d: 0 });
});

test('registrul: maximul dintre tomberoanele bifate și declarația în vigoare; la scădere, rectificativă; documentul doar când arată mai mult', async () => {
  const doc = (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'x', 'x/t19', 'h-t19', $2) returning id`, [firmaA, A])).rows[0].id;
  const t = await ca(A, async (q) => (await q(`insert into tarife_firma (firma_id, categorie, coduri_deseuri, unitate, tarif, valabil_de_la, valabil_pana_la, sursa, document_id)
    values ($1, 'reziduale', '{}', 'm3', 200, '2019-01-01', '2019-12-31', 'Contract 2019', $2) returning id`, [firmaA, doc])).rows[0].id);
  const dec = (await sql(`select id from declaratii where punct_lucru_id = $1 limit 1`, [punctA])).rows[0].id;
  // declarația anuală a pus 500 kg în aprilie 2019; firma bifează tomberoanele: 240 l × 1 × 4,33 = 1,0392 m³ × densitatea UAT
  await sql(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, sursa, declaratie_id)
             values ($1, $2, $3, '20 03 01', 500, '2019-04-30', 'declaratie', $4)`, [firmaA, punctA, colector, dec]);
  const kg = Number(await ca(A, async (q) => (await q(`insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, volum_l, nr_containere, frecventa, nr_ridicari)
                        values ($1, $2, '2019-04-01', $3, 240, 1, 'săptămânal', 4.33) returning kg`, [firmaA, punctA, t])).rows[0].kg));
  assert.ok(kg > 100 && kg < 500);
  const ev = async () => (await ca(A, async (q) => (await q(
    `select total_kg::float kg, din_declaratie_kg::float d, din_documente_kg::float doc from evidenta_lunara
     where punct_lucru_id = $1 and luna = '2019-04-01' and cod_deseu = '20 03 01'`, [punctA])).rows[0]));
  // tomberoane sub declarație: rămâne cantitatea declarată (plătește cât a declarat până depune rectificativa)
  assert.deepEqual(await ev(), { kg: 500, d: 500, doc: null });
  const sub = await ca(A, async (q) => (await q(`select cod_deseu, bifat_kg::float b, declarat_kg::float d from tomberoane_sub_declaratie($1, '2019-04-01')`, [firmaA])).rows);
  assert.deepEqual(sub, [{ cod_deseu: '20 03 01', b: kg, d: 500 }]);
  // predare cu document mai mică: rămâne cantitatea declarată
  await ca(A, (q) => q(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
                        values ($1, $2, $3, '20 03 01', 300, '2019-04-15', 'aviz', 'TB-1')`, [firmaA, punctA, colector]));
  assert.equal((await ev()).kg, 500);
  // încă 250 kg cu document: 550 > 500 declarat, se ia cantitatea din documente
  await ca(A, (q) => q(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
                        values ($1, $2, $3, '20 03 01', 250, '2019-04-25', 'aviz', 'TB-2')`, [firmaA, punctA, colector]));
  assert.deepEqual(await ev(), { kg: 550, d: null, doc: 550 });
  // mai, declarație 100 kg, tomberoane bifate mai multe: creșterea intră direct, fără semnal
  await sql(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, sursa, declaratie_id)
             values ($1, $2, $3, '20 03 01', 100, '2019-05-31', 'declaratie', $4)`, [firmaA, punctA, colector, dec]);
  await ca(A, (q) => q(`insert into tomberoane_lunare (firma_id, punct_lucru_id, luna, tarif_id, volum_l, nr_containere, frecventa, nr_ridicari)
                        values ($1, $2, '2019-05-01', $3, 240, 1, 'săptămânal', 4.33)`, [firmaA, punctA, t]));
  const mai = (await ca(A, async (q) => (await q(`select total_kg::float kg from evidenta_lunara where punct_lucru_id = $1 and luna = '2019-05-01' and cod_deseu = '20 03 01'`, [punctA])).rows[0]));
  assert.equal(mai.kg, kg);
  assert.equal((await ca(A, async (q) => (await q(`select * from tomberoane_sub_declaratie($1, '2019-05-01')`, [firmaA])).rows)).length, 0);
  // firma B nu vede tomberoanele firmei A în evidență
  assert.equal(await ca(B, async (q) => (await q(`select count(*)::int n from predari_efective where punct_lucru_id = $1`, [punctA])).rows[0].n), 0);
});

test('copia documentului se poate adăuga la o predare și în luna închisă; doar un document al firmei, fără alte schimbări', async () => {
  const docNou = async (firma, u, h) => (await sql(`insert into documente (firma_id, tip, cale_storage, hash, incarcat_de) values ($1, 'document_predare', $2, $2, $3) returning id`, [firma, h, u])).rows[0].id;
  const id = await ca(A, async (q) => (await q(`insert into predari (firma_id, punct_lucru_id, colector_id, cod_deseu, cantitate_kg, data, tip_document, numar_document)
    values ($1, $2, $3, '15 01 01', 40, '2018-05-10', 'aviz', 'DOV-1') returning id`, [firmaA, punctA, colector])).rows[0].id);
  await ca(A, (q) => q(`select inchide_luna($1, '2018-05-01')`, [punctA]));
  const dA = await docNou(firmaA, A, 'dov-a'), dB = await docNou(firmaB, B, 'dov-b');
  await assert.rejects(ca(A, (q) => q('update predari set document_id = $2 where id = $1', [id, dB])), /nu aparține firmei/);
  await assert.rejects(ca(A, (q) => q('update predari set document_id = $2, cantitate_kg = 90 where id = $1', [id, dA])), /închisă/);
  assert.equal(await ca(B, async (q) => (await q('update predari set document_id = $2 where id = $1', [id, dB])).rowCount), 0);
  await ca(A, (q) => q('update predari set document_id = $2 where id = $1', [id, dA]));
  const { rows } = await sql('select document_id, cantitate_kg::float kg from predari where id = $1', [id]);
  assert.deepEqual(rows[0], { document_id: dA, kg: 40 });
  // copia odată pusă nu se mai schimbă în luna închisă
  await assert.rejects(ca(A, (q) => q('update predari set document_id = null where id = $1', [id])), /închisă/);
});
