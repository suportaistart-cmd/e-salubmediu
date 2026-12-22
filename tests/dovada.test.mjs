// Regulile de dovadă din dosar (fără bază de date): npm run test:dovada
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autorizatieLaData, lipsuriMunicipal, lipsuriPredare } from '../src/app/f/[firma]/dosar/dovada.ts';

const aut = { colector_id: 'c', numar: '1', emitent: null, valabil_de_la: '2026-01-01', valabil_pana_la: '2026-06-30', coduri_deseuri: ['15 01 01'], document_link: null };
const separat = { tip: 'colector_separat', data: '2026-01-10', valabil_pana_la: '2026-12-31' };

test('predare pe contract separat: document, contract și autorizație valabile la data predării', () => {
  const p = { data: '2026-06-30', document_id: 'd' };
  assert.deepEqual(lipsuriPredare(p, separat, aut), []);
  assert.equal(lipsuriPredare({ ...p, document_id: null }, separat, aut).length, 1);
  assert.equal(lipsuriPredare({ ...p, data: '2026-01-09' }, separat, aut).length, 1);
  assert.equal(lipsuriPredare(p, null, null).length, 2);
});

test('autorizația: colectorul, codul și perioada', () => {
  assert.equal(autorizatieLaData([aut], 'c', '15 01 01', '2026-06-30'), aut);
  for (const [c, cod, data] of [['x', '15 01 01', '2026-03-01'], ['c', '20 01 40', '2026-03-01'], ['c', '15 01 01', '2026-07-01'], ['c', '15 01 01', '2025-12-31']])
    assert.equal(autorizatieLaData([aut], c, cod, data), null);
});

test('operatorul UAT: predarea cu document cere doar copia', () => {
  assert.deepEqual(lipsuriPredare({ data: '2026-02-01', document_id: 'd' }, { ...separat, tip: 'operator_uat' }, null), []);
});

test('municipal: decizia cu copie și cel puțin o dovadă de plată', () => {
  assert.deepEqual(lipsuriMunicipal({ document_id: 'd' }, [{ document_id: null }, { document_id: 'p' }]), []);
  assert.deepEqual(lipsuriMunicipal(null, []), ['decizia de impunere', 'dovada plății']);
  assert.deepEqual(lipsuriMunicipal({ document_id: null }, [{ document_id: null }]), ['copia deciziei de impunere', 'copia dovezii de plată']);
});
