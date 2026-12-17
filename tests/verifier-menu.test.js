// tests/verifier-menu.test.js
// Lance avec : node tests/verifier-menu.test.js
// Vérifie verifierMenu sur des recettes d'exemple, sans appel IA.

const { verifierMenu } = require('../api/_lib/verifierMenu');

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

// ── Helpers ─────────────────────────────────────────────────────────────────

// Construit un mc (entrée chiens[i]) minimal pour les tests.
// ings : [[name, qty_g_jour], ...] — kcal_100g non utilisé (verifierMenu appelle kcalPour100g)
function buildMc({ chien_id, ings, batchSpecial = '', apports = [] }) {
  return {
    chien_id,
    recette: {
      ingredients: ings.map(([name]) => ({ name, qty: '10 g' })),
    },
    ingredients_grammes_crus: ings.map(([name, qty_g_jour]) => ({ name, qty_g_jour })),
    batch_special: batchSpecial,
    apports,
  };
}

// ── Chien 1 : chihuahua 2 kg senior (cible ≈ 170 kcal/j) ───────────────────
// Valeurs Ciqual : bœuf haché 5% → 121 kcal/100g, patate douce → 86, courgette → 16, huile de colza → 900
// CMV adulte → hors table → 0 kcal
console.log('\n── Chihuahua senior 2 kg (cible 170 kcal) ──');

const chihuahua  = { id: 'chi1', poids: 2, allergies: [] };
const ciblesChi  = { chi1: 170 };

test('Recette correcte (acceptée)', () => {
  // 90×121/100 + 30×86/100 + 20×16/100 + 3×900/100 = 108.9+25.8+3.2+27 = 164.9 kcal → ±3% de 170 ✓
  const menu = buildMc({
    chien_id: 'chi1',
    ings: [
      ['bœuf haché 5%',  90],
      ['patate douce',   30],
      ['courgette',      20],
      ['huile de colza',  3],
      ['CMV adulte',      1],
    ],
    batchSpecial: 'Ajouter 3 g huile de colza + 1 g CMV',
  });
  const { ok, raisons } = verifierMenu(menu, chihuahua, ciblesChi, 7);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

test('Recette à 75 kcal (refusée — calories trop basses)', () => {
  // 43×121/100 + 19×86/100 + 15×16/100 + 2×900/100 = 52.0+16.3+2.4+18 = 88.7 kcal → -48% de 170 ✗
  const menu = buildMc({
    chien_id: 'chi1',
    ings: [
      ['bœuf haché 5%',  43],
      ['patate douce',   19],
      ['courgette',      15],
      ['huile de colza',  2],
      ['CMV adulte',    0.5],
    ],
    batchSpecial: 'Ajouter huile + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, chihuahua, ciblesChi, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Calories')), `Raison calorie manquante: ${raisons.join('; ')}`);
});

test('Recette sans CMV (refusée)', () => {
  const menu = buildMc({
    chien_id: 'chi1',
    ings: [
      ['bœuf haché 5%',  90],
      ['patate douce',   30],
      ['courgette',      20],
      ['huile de colza',  3],
    ],
    batchSpecial: 'Ajouter 3 g huile de colza',
  });
  const { ok, raisons } = verifierMenu(menu, chihuahua, ciblesChi, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('CMV')), `Raison CMV manquante: ${raisons.join('; ')}`);
});

test('Huile seulement dans batch_special (refusée)', () => {
  const menu = buildMc({
    chien_id: 'chi1',
    ings: [
      ['bœuf haché 5%', 90],
      ['patate douce',  30],
      ['courgette',     20],
      ['CMV adulte',     1],
      // huile absente de ingredients_grammes_crus
    ],
    batchSpecial: 'Ajouter 3 g huile de colza',
  });
  const { ok, raisons } = verifierMenu(menu, chihuahua, ciblesChi, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Huile')), `Raison huile manquante: ${raisons.join('; ')}`);
});

// ── Chien 2 : braque 25 kg (poids de forme, cible 1200 kcal/j) ───────────────
// Valeurs Ciqual : poulet → 119 kcal/100g, patate douce → 86, courgette → 16, huile → 900
console.log('\n── Braque 25 kg (cible 1200 kcal) ──');

const braque    = { id: 'bra1', poids: 25, allergies: [] };
const ciblesBra = { bra1: 1200 };

test('Braque recette correcte (acceptée)', () => {
  // 600×119/100 + 150×86/100 + 50×16/100 + 30×900/100 = 714+129+8+270 = 1121 kcal → ±6.6% de 1200 ✓
  const menu = buildMc({
    chien_id: 'bra1',
    ings: [
      ['poulet',          600],
      ['patate douce',    150],
      ['courgette',        50],
      ['huile de colza',   30],
      ['CMV adulte',        5],
    ],
    batchSpecial: 'Ajouter huile de colza + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, braque, ciblesBra, 7);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

// ── Chien 3 : chien 21 kg allergique au poisson ──────────────────────────────
// Valeurs Ciqual : dinde → 130, courgette → 16, huile de saumon → 900, haricots verts → 31
console.log('\n── Chien 21 kg allergique au poisson (cible 1000 kcal) ──');

const chienPoisson  = { id: 'poi1', poids: 21, allergies: ['poisson'] };
const ciblesPoi     = { poi1: 1000 };

test('Recette avec huile de saumon (refusée — allergie)', () => {
  // calories ~768 kcal (< 900) ET allergie saumon → double échec, allergie présente ✓
  const menu = buildMc({
    chien_id: 'poi1',
    ings: [
      ['dinde',          500],
      ['courgette',       80],
      ['huile de saumon', 10],
      ['CMV adulte',       5],
      ['haricots verts',  50],
    ],
    batchSpecial: 'Ajouter huile de saumon + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, chienPoisson, ciblesPoi, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Allergie')), `Raison allergie manquante: ${raisons.join('; ')}`);
});

test('Recette avec colza et lin (acceptée — pas de poisson)', () => {
  // 580×130/100 + 120×86/100 + 50×16/100 + 15×900/100 = 754+103+8+135 = 1000.2 kcal ✓
  // graine de lin hors table → kcal ignorées, poids <1% total → non bloquant
  const menu = buildMc({
    chien_id: 'poi1',
    ings: [
      ['dinde',           580],
      ['patate douce',    120],
      ['courgette',        50],
      ['huile de colza',   15],
      ['graine de lin',     5],
      ['CMV adulte',        5],
    ],
    batchSpecial: 'Ajouter huile de colza + graine de lin + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, chienPoisson, ciblesPoi, 7);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

// ── Chien 4 : épagneul 13 kg actif ───────────────────────────────────────────
// Valeurs Ciqual : bœuf haché 5% → 121, patate douce → 86, courgette → 16, huile → 900
// bœuf haché (générique) → 150
console.log('\n── Épagneul 13 kg actif (cible 850 kcal) ──');

const epagneul  = { id: 'epa1', poids: 13, allergies: [] };
const ciblesEpa = { epa1: 850 };

test('Épagneul recette correcte (acceptée)', () => {
  // 500×121/100 + 100×86/100 + 50×16/100 + 15×900/100 = 605+86+8+135 = 834 kcal → ±1.9% ✓
  const menu = buildMc({
    chien_id: 'epa1',
    ings: [
      ['bœuf haché 5%',  500],
      ['patate douce',   100],
      ['courgette',       50],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
    batchSpecial: 'Ajouter huile de colza + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, epagneul, ciblesEpa, 7);
  assert(ok, `Attendu OK mais: ${raisons.join('; ')}`);
});

test('Épagneul recette à 138 % de la cible (refusée — calories trop hautes)', () => {
  // bœuf haché (générique 150) : 600×150/100 + 150×86/100 + 50×16/100 + 15×900/100
  //   = 900+129+8+135 = 1172 kcal → 138% de 850 → -38% de cible (>10%) ✗
  const menu = buildMc({
    chien_id: 'epa1',
    ings: [
      ['bœuf haché',     600],
      ['patate douce',   150],
      ['courgette',       50],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
    batchSpecial: 'Ajouter huile de colza + CMV',
  });
  const { ok, raisons } = verifierMenu(menu, epagneul, ciblesEpa, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Calories')), `Raison calorie manquante: ${raisons.join('; ')}`);
});

// ── Contrôles race / vocabulaire ─────────────────────────────────────────────

function buildMcRace({ chien_id, ings, titre = '', note = '', pourquoi = '', batchSpecial = '' }) {
  return {
    chien_id,
    recette: {
      titre,
      note,
      pourquoi,
      ingredients: ings.map(([name]) => ({ name, qty: '10 g' })),
    },
    ingredients_grammes_crus: ings.map(([name, qty]) => ({ name, qty_g_jour: qty })),
    batch_special: batchSpecial,
    apports: [],
  };
}

// ── Labrador (race cuivre) ───────────────────────────────────────────────────
console.log('\n── Labrador race cuivre — foie interdit ──');

const labrador   = { id: 'lab1', race: 'labrador', poids: 25, allergies: [] };
const ciblesLab  = { lab1: 1100 };

test('Labrador sans foie (recette acceptée)', () => {
  // 490×125/100 + 120×86/100 + 50×16/100 + 15×900/100 = 612.5+103.2+8+135 = 858.7 — pas la cible kcal mais test race
  const mc = buildMcRace({
    chien_id: 'lab1',
    ings: [
      ['bœuf maigre',    490],
      ['patate douce',   120],
      ['courgette',       50],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
  });
  const { raisons } = verifierMenu(mc, labrador, ciblesLab, 7);
  assert(!raisons.some(r => r.includes('Cuivre')), `Raison cuivre inattendue: ${raisons.join('; ')}`);
});

test('Labrador avec foie de bœuf (refusé — cuivre)', () => {
  const mc = buildMcRace({
    chien_id: 'lab1',
    ings: [
      ['foie de bœuf',   100],
      ['patate douce',   120],
      ['courgette',       50],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
  });
  const { ok, raisons } = verifierMenu(mc, labrador, ciblesLab, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Cuivre') && r.includes('foie')),
    `Raison cuivre/foie manquante: ${raisons.join('; ')}`);
});

test('Labrador avec cœur de bœuf (autorisé — pas un foie)', () => {
  const mc = buildMcRace({
    chien_id: 'lab1',
    ings: [
      ['cœur de bœuf',  200],
      ['patate douce',  120],
      ['courgette',      50],
      ['huile de colza', 15],
      ['CMV adulte',      5],
    ],
  });
  const { raisons } = verifierMenu(mc, labrador, ciblesLab, 7);
  assert(!raisons.some(r => r.includes('Cuivre')), `Cœur refusé à tort: ${raisons.join('; ')}`);
});

// ── Setter irlandais (race gluten) ───────────────────────────────────────────
console.log('\n── Setter irlandais race gluten ──');

const setter   = { id: 'set1', race: 'setter irlandais', poids: 25, allergies: [] };
const ciblesSet = { set1: 1100 };

test('Setter irlandais avec avoine (refusé — gluten)', () => {
  const mc = buildMcRace({
    chien_id: 'set1',
    ings: [
      ['agneau',          400],
      ['flocons d\'avoine', 80],
      ['carotte',          80],
      ['huile de colza',   15],
      ['CMV adulte',        5],
    ],
  });
  const { ok, raisons } = verifierMenu(mc, setter, ciblesSet, 10);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Gluten') && r.includes('avoine')),
    `Raison gluten/avoine manquante: ${raisons.join('; ')}`);
});

// ── Vocabulaire interdit ──────────────────────────────────────────────────────
console.log('\n── Vocabulaire interdit dans les textes ──');

const chienBase  = { id: 'voc1', poids: 15, allergies: [] };
const ciblesVoc  = {};

test('Recette avec "naturopathie" dans le titre (refusée)', () => {
  const mc = {
    chien_id: 'voc1',
    recette: {
      titre: 'Menu naturopathie pour Max',
      note: '',
      pourquoi: '',
      ingredients: [],
    },
    ingredients_grammes_crus: [],
    batch_special: '',
    apports: [],
  };
  const { ok, raisons } = verifierMenu(mc, chienBase, ciblesVoc, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('naturopathie')),
    `Raison vocabulaire manquante: ${raisons.join('; ')}`);
});

test('Recette avec "soigner" dans la note (refusée)', () => {
  const mc = {
    chien_id: 'voc1',
    recette: {
      titre: 'Menu printemps',
      note: 'Ce menu va soigner les articulations de Max.',
      pourquoi: '',
      ingredients: [],
    },
    ingredients_grammes_crus: [],
    batch_special: '',
    apports: [],
  };
  const { ok, raisons } = verifierMenu(mc, chienBase, ciblesVoc, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('soigner')),
    `Raison vocabulaire manquante: ${raisons.join('; ')}`);
});

// ── Schnauzer nain en décembre (oxalate prime sur la saison) ─────────────────
console.log('\n── Schnauzer nain en décembre — oxalate prime sur saison ──');

const schnauzer   = { id: 'sch1', race: 'schnauzer nain', poids: 7, allergies: [] };
const ciblesSch   = { sch1: 400 };

test('Schnauzer nain dec + epinards (refusé — oxalate, même si de saison)', () => {
  // En décembre, epinards figurent dans CALENDRIER[12] → legumeFraisHorsSaison retourne null.
  // La règle race-oxalate doit quand même les refuser.
  const mc = buildMcRace({
    chien_id: 'sch1',
    ings: [
      ['agneau maigre',   200],
      ['epinards frais',   80],
      ['carotte',          60],
      ['huile de colza',   10],
      ['CMV adulte',        5],
    ],
  });
  const { ok, raisons } = verifierMenu(mc, schnauzer, ciblesSch, 12);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Oxalate') && r.includes('pinard')),
    `Raison oxalate/epinards manquante: ${raisons.join('; ')}`);
  assert(!raisons.some(r => r.includes('hors saison') && r.includes('pinard')),
    'epinards ne doivent pas déclencher "hors saison" en décembre');
});

// ── Chien sous traitement — plantes interdites ───────────────────────────────
console.log('\n── Chien sous traitement — plante dans la recette ──');

const chienTraite  = { id: 'tra1', race: 'labrador', poids: 25, allergies: [], traitements: 'antiparasitaire' };
const ciblesTra    = { tra1: 1100 };

test('Labrador sous traitement + curcuma (refusé — plante interdite)', () => {
  const mc = buildMcRace({
    chien_id: 'tra1',
    ings: [
      ['bœuf maigre',    490],
      ['patate douce',   120],
      ['courgette',       50],
      ['curcuma',          2],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
  });
  const { ok, raisons } = verifierMenu(mc, chienTraite, ciblesTra, 7);
  assert(!ok, 'Attendu ECHEC mais vérification passée');
  assert(raisons.some(r => r.includes('Plante') && r.includes('curcuma')),
    `Raison plante/curcuma manquante: ${raisons.join('; ')}`);
});

test('Labrador sans traitement + curcuma (accepté côté plante)', () => {
  const chienSain = { id: 'san1', race: 'labrador', poids: 25, allergies: [] };
  const mc = buildMcRace({
    chien_id: 'san1',
    ings: [
      ['bœuf maigre',    490],
      ['patate douce',   120],
      ['courgette',       50],
      ['curcuma',          2],
      ['huile de colza',  15],
      ['CMV adulte',       5],
    ],
  });
  const { raisons } = verifierMenu(mc, chienSain, { san1: 1100 }, 7);
  assert(!raisons.some(r => r.includes('Plante')),
    `Plante refusée à tort sans traitement: ${raisons.join('; ')}`);
});

// ── Vocabulaire interdit étendu (étape 1) ───────────────────────────────────
console.log('\n── Vocabulaire interdit étendu ──');

const chienVoc2  = { id: 'voc2', race: 'labrador', poids: 25, allergies: [] };
const ciblesVoc2 = { voc2: 1100 };

function buildMcVoc(texte) {
  return {
    chien_id: 'voc2',
    recette: { titre: '', note: texte, pourquoi: '', ingredients: [] },
    ingredients_grammes_crus: [],
    batch_special: '',
    apports: [],
  };
}

test('Menu avec "soulager" dans la note (refusé)', () => {
  const { ok, raisons } = verifierMenu(buildMcVoc('Peut soulager les douleurs.'), chienVoc2, ciblesVoc2, 7);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('soulager')), `Raison vocab manquante: ${raisons.join('; ')}`);
});

test('Menu avec "hypoallergénique" dans la note (refusé)', () => {
  const { ok, raisons } = verifierMenu(buildMcVoc('Recette hypoallergénique.'), chienVoc2, ciblesVoc2, 7);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('hypoallergenique')), `Raison vocab manquante: ${raisons.join('; ')}`);
});

test('Menu avec "anti-inflammatoire" dans le titre (refusé)', () => {
  const mc = { ...buildMcVoc(''), recette: { titre: 'Repas anti-inflammatoire', note: '', pourquoi: '', ingredients: [] } };
  const { ok, raisons } = verifierMenu(mc, chienVoc2, ciblesVoc2, 7);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('anti-inflammatoire')), `Raison vocab manquante: ${raisons.join('; ')}`);
});

test('Menu avec "complément alimentaire" dans la note (refusé)', () => {
  const { ok, raisons } = verifierMenu(buildMcVoc('Ajouter un complément alimentaire.'), chienVoc2, ciblesVoc2, 7);
  assert(!ok, 'Attendu ECHEC');
  assert(raisons.some(r => r.includes('complement alimentaire')), `Raison vocab manquante: ${raisons.join('; ')}`);
});

// ── Résultats ────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`Résultat : ${passed} OK, ${failed} ÉCHEC`);
if (failed > 0) {
  console.log('BILAN : TESTS ÉCHOUÉS');
  process.exit(1);
} else {
  console.log('BILAN : TOUS LES TESTS PASSENT');
  process.exit(0);
}
