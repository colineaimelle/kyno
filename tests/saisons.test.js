// tests/saisons.test.js
// Tests du calendrier saisonnier et de la vérification des légumes hors saison.

const { verifierMenu } = require('../api/_lib/verifierMenu');
const { legumeFraisHorsSaison, estInterditAbsolu, legumesDuMois } = require('../api/_lib/saisons');

let passed = 0;
let failed = 0;

function test(label, fn) {
  try {
    fn();
    console.log(`  OK  ${label}`);
    passed++;
  } catch (e) {
    console.log(`ECHEC ${label}`);
    console.log(`      ${e.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion échouée');
}

// ── Helper ──────────────────────────────────────────────────────────────────
function buildMc(chien_id, ings) {
  return {
    chien_id,
    recette:  { ingredients: ings.map(([name]) => ({ name, qty: '10 g' })) },
    ingredients_grammes_crus: ings.map(([name, qty]) => ({ name, qty_g_jour: qty })),
    batch_special: '',
    apports: [],
  };
}

const chien = { id: 'test1', poids: 15, allergies: [] };
const cibles = { test1: 700 };

// Recette de base valide en décembre (sans légume hors saison)
// potimarron 23 kcal/100g · carotte 41 · patate douce 86 · dinde 130 · huile 900 · CMV 0
// 300×130/100 + 100×86/100 + 80×41/100 + 60×23/100 + 20×900/100 + 3×0
// = 390 + 86 + 32.8 + 13.8 + 180 = 702.6 kcal ≈ 700 ✓
const baseDecembre = [
  ['dinde',          300],
  ['patate douce',   100],
  ['carotte',         80],
  ['potimarron',      60],
  ['huile de colza',  20],
  ['CMV adulte',       3],
];

// ── Tests saisons.js (unitaires) ─────────────────────────────────────────────
console.log('\n── saisons.js — unitaire ──');

test('décembre : courgette hors saison', () => {
  const res = legumeFraisHorsSaison('courgette', 12);
  assert(res !== null, 'courgette en décembre devrait être hors saison');
});

test('décembre : potimarron en saison', () => {
  const res = legumeFraisHorsSaison('potimarron', 12);
  assert(res === null, 'potimarron en décembre devrait être en saison');
});

test('juillet : courgette en saison', () => {
  const res = legumeFraisHorsSaison('courgette', 7);
  assert(res === null, 'courgette en juillet devrait être en saison');
});

test('poireau : toujours interdit (allium)', () => {
  assert(estInterditAbsolu('poireau'), 'poireau devrait être interdit absolu');
});

test('oignon : toujours interdit (allium)', () => {
  assert(estInterditAbsolu('oignon'), 'oignon devrait être interdit absolu');
});

test('ail : toujours interdit (allium)', () => {
  assert(estInterditAbsolu('ail'), 'ail devrait être interdit absolu');
});

test('raisin : toujours interdit', () => {
  assert(estInterditAbsolu('raisin'), 'raisin devrait être interdit absolu');
});

test('patate douce : jamais hors saison', () => {
  const res = legumeFraisHorsSaison('patate douce', 12);
  assert(res === null, 'patate douce devrait toujours être autorisée');
});

test('carotte : valide en décembre', () => {
  const res = legumeFraisHorsSaison('carotte', 12);
  assert(res === null, 'carotte devrait être valide en décembre');
});

test('décembre : calendrier contient 10 légumes', () => {
  const liste = legumesDuMois(12);
  assert(liste.length === 10, `Attendu 10 légumes en décembre, obtenu ${liste.length}`);
});

// ── Tests verifierMenu (intégration saison) ──────────────────────────────────
console.log('\n── verifierMenu — légumes de saison ──');

test('décembre + courgette → refusé (hors saison)', () => {
  const mc = buildMc('test1', [
    ...baseDecembre,
    ['courgette', 50], // ← hors saison en décembre
  ]);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 12);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('hors saison') && r.includes('courgette')),
    `Raison hors saison manquante: ${raisons.join('; ')}`);
});

test('décembre + potimarron → accepté', () => {
  const mc = buildMc('test1', baseDecembre);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 12);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

test('poireau dans une recette → toujours refusé', () => {
  const mc = buildMc('test1', [
    ...baseDecembre,
    ['poireau', 30], // ← interdit absolu
  ]);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 7); // même en été
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('interdit absolu') || r.includes('poireau')),
    `Raison allium manquante: ${raisons.join('; ')}`);
});

test('oignon dans une recette → toujours refusé', () => {
  const mc = buildMc('test1', [
    ...baseDecembre,
    ['oignon', 30],
  ]);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 6);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('interdit absolu') || r.includes('oignon')),
    `Raison allium manquante: ${raisons.join('; ')}`);
});

test('juillet + haricot vert → accepté', () => {
  // Recette juillet : dinde, carotte, haricot vert, patate douce, huile, CMV
  // 300×130 + 80×41 + 100×31 + 50×86 + 20×900 + 3×0 = 390+32.8+31+43+180 = 676.8 → ≈ 700 (3.3% tolérance)
  const mc = buildMc('test1', [
    ['dinde',          300],
    ['carotte',         80],
    ['haricot vert',   100],
    ['patate douce',    50],
    ['huile de colza',  20],
    ['CMV adulte',       3],
  ]);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 7);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

test('janvier + courgette → refusé (hors saison)', () => {
  const mc = buildMc('test1', [
    ...baseDecembre,
    ['courgette', 40],
  ]);
  const { ok, raisons } = verifierMenu(mc, chien, cibles, 1);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('hors saison')),
    `Raison hors saison manquante: ${raisons.join('; ')}`);
});

// ── Résultats ─────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`Résultat : ${passed} OK, ${failed} ÉCHEC`);
if (failed > 0) {
  console.log('BILAN : TESTS ÉCHOUÉS');
  process.exit(1);
} else {
  console.log('BILAN : TOUS LES TESTS PASSENT');
  process.exit(0);
}
