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
                  'valori_indicatori', 'persoane_firma', 'obligatii', 'decizii_impunere', 'plati', 'jurnal_modificari'];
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

test('declarația depusă generează predări lunare, confirmabile, iar decizia cere motiv la diferență', async () => {
  await ca(A, (q) => q(`insert into contracte (firma_id, colector_id, tip, numar, data) values ($1, $2, 'operator_uat', 'C-1', '2025-01-01')`, [firmaA, colector]));
  // Cu contract și fără taxă pentru firmele cu contract: nu e nevoie de declarație.
  const e0 = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  await assert.rejects(ca(A, (q) => q('select genereaza_declaratie($1)', [e0])), /nu e necesară/);
  await sql('update sabloane_uat set se_aplica_firmelor_cu_contract = true where id = $1', [sablon]);
  const e = await ca(A, async (q) => (await q('select calculeaza_estimare($1, 2025) id', [punctA])).rows[0].id);
  const d = await ca(A, async (q) => (await q('select genereaza_declaratie($1) id', [e])).rows[0].id);
  await ca(A, (q) => q(`update declaratii set stare = 'depusa', numar_inregistrare = '123', depusa_la = '2025-02-01' where id = $1`, [d]));
  const n = await ca(A, async (q) => (await q('select genereaza_predari_declarate($1) n', [d])).rows[0].n);
  assert.equal(n, 12);
  const c = await ca(opA, async (q) => (await q(`select confirma_luna($1, '2025-03-01') n`, [punctA])).rows[0].n);
  assert.equal(c, 1);
  const suma = Number((await sql('select suma from declaratii where id = $1', [d])).rows[0].suma);
  await assert.rejects(ca(A, (q) => q(
    `insert into decizii_impunere (firma_id, declaratie_id, uat_id, numar, data, perioada, suma) values ($1, $2, $3, 'D1', '2025-03-01', '2025', $4)`,
    [firmaA, d, uatId, suma + 100])), /motivul/);
  await ca(A, (q) => q(
    `insert into decizii_impunere (firma_id, declaratie_id, uat_id, numar, data, perioada, suma) values ($1, $2, $3, 'D1', '2025-03-01', '2025', $4)`,
    [firmaA, d, uatId, suma]));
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
      values ($1, $2, $3, '15 01 01', 100, '2027-03-10', 'aviz', 'M-1', 'reciclare')`, [firmaA, punct, colector]);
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
  // reziduale: 803 − 100 − 70 = 633 kg / 350 kg/m³; tomberon 240 l = 0,24 × 269 lei, 0,24 × 350 kg
  assert.equal(Number(cat.reziduale.kg), 633);
  assert.equal(Number(cat.biodegradabile.kg), 70);
  assert.equal(Number(cat.biodegradabile.tarif_lei_m3), 269);
  assert.equal(Number(cat.biodegradabile.densitate_kg_m3), 350);
  assert.equal(Number(cat.reziduale.pret_tomberon), 64.56);
  assert.equal(Number(cat.reziduale.kg_pe_tomberon), 84);
  assert.equal(Number(cat.reziduale.densitate_kg_m3), 350);
  assert.equal(Number(cat.reciclabile.densitate_kg_m3), 150);
  // reciclabile: 100 kg / 150 kg/m³; container 1100 l = 1,1 × 310,52 lei
  assert.equal(Number(cat.reciclabile.pret_tomberon), 341.57);
  // firma are contract cu operatorul: multiplicator 1, iar tarifele se trec oricum în declarație
  const asteptat = Math.round(633 / 350 * 269 * 100) / 100 + Math.round(100 / 150 * 310.52 * 100) / 100 + Math.round(70 / 350 * 269 * 100) / 100;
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

test('densitățile implicite SMID ADI Dobrogea: reziduale 350, reciclabile 150, bio 350 kg/m³', async () => {
  const d = Object.fromEntries((await sql(`select fractie, kg_m3 from densitati`)).rows.map((r) => [r.fractie, Number(r.kg_m3)]));
  assert.equal(d['Reziduale, amestec'], 350);
  assert.equal(d['Reciclabile amestecate'], 150);
  assert.equal(d['Resturi alimentare'], 350);
});

test('abonamentul expirat lasă doar citirea', async () => {
  await sql(`update firme set stare_abonament = 'expirat' where id = $1`, [firmaB]);
  await assert.rejects(ca(B, (q) => q(
    `insert into puncte_lucru (firma_id, denumire, adresa, uat_id) values ($1, 'x', 'x', $2)`, [firmaB, uatId])));
  const n = await ca(B, async (q) => (await q('select count(*)::int n from puncte_lucru')).rows[0].n);
  assert.equal(n, 1);
});
