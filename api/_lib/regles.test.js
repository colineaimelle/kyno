'use strict';

const { reglesPourChien, matchRace, normaliserRace, saisonDuMois } = require('./regles');

let passed = 0, failed = 0;

function assert(condition, message) {
  if (condition) { console.log(`  ✓  ${message}`); passed++; }
  else           { console.error(`  ✗  ${message}`); failed++; }
}

function hasRegle(regles, id) {
  return regles.some(r => r.id === id);
}

console.log('\n=== Tests regles.js — matchRace ===\n');

assert(matchRace('golden retriever', ['golden retriever']),           '"golden retriever" exact');
assert(matchRace('golden', ['golden retriever']),                     '"golden" abrégé → golden retriever');
assert(matchRace('berger-allemand', ['berger allemand']),             '"berger-allemand" tiret → berger allemand');
assert(matchRace('labrador retriever', ['labrador']),                 '"labrador retriever" ⊃ labrador');
assert(matchRace('cavalier', ['cavalier king charles']),              '"cavalier" abrégé → cavalier king charles');
assert(matchRace('schnauzer nain', ['schnauzer nain']),               '"schnauzer nain" exact');
assert(matchRace('schnauzer', ['schnauzer nain']),                    '"schnauzer" ⊂ schnauzer nain');
assert(matchRace('Berger Allemand', ['berger allemand']),             'casse insensible');
assert(matchRace('Berger Belge Malinois', ['berger belge']),          '"berger belge malinois" ⊃ berger belge');
assert(!matchRace('', ['labrador']),                                  'race vide → false');
assert(!matchRace('chat', ['labrador', 'golden retriever']),          'race inconnue → false');
assert(!matchRace('chi', ['chihuahua']),                              'sous-chaîne trop courte (< 5) → false');

console.log('\n=== Tests regles.js — saisonDuMois ===\n');

assert(saisonDuMois(3)  === 'printemps', 'mars → printemps');
assert(saisonDuMois(6)  === 'ete',       'juin → été');
assert(saisonDuMois(10) === 'automne',   'octobre → automne');
assert(saisonDuMois(12) === 'hiver',     'décembre → hiver');
assert(saisonDuMois(1)  === 'hiver',     'janvier → hiver');

console.log('\n=== Tests regles.js — reglesPourChien : saisons ===\n');

{
  const mars = new Date(2026, 2, 15); // mars
  const regles = reglesPourChien({ race: 'labrador', poids: 20, age: '3 à 7 ans' }, mars);
  assert(hasRegle(regles, 'saison-printemps'), 'mars → saison-printemps');
  assert(!hasRegle(regles, 'saison-hiver'),   'mars → pas saison-hiver');
}
{
  const dec = new Date(2026, 11, 1); // décembre
  const regles = reglesPourChien({ race: 'labrador', poids: 20, age: '3 à 7 ans' }, dec);
  assert(hasRegle(regles, 'saison-hiver'),       'décembre → saison-hiver');
  assert(!hasRegle(regles, 'saison-printemps'), 'décembre → pas saison-printemps');
}

console.log('\n=== Tests regles.js — reglesPourChien : berger allemand ===\n');

{
  // Berger allemand 25 kg, 5 ans → articulations + torsion + digestion + peau
  const regles = reglesPourChien({ race: 'berger allemand', poids: 25, age: '3 à 7 ans' }, new Date(2026, 11, 1));
  assert(hasRegle(regles, 'race-articulations'),     'berger allemand → articulations');
  assert(hasRegle(regles, 'race-torsion'),           'berger allemand → torsion');
  assert(hasRegle(regles, 'race-digestion-sensible'),'berger allemand → digestion sensible');
  assert(hasRegle(regles, 'race-peau-atopie'),       'berger allemand → peau-atopie');
}

console.log('\n=== Tests regles.js — reglesPourChien : dalmatien ===\n');

{
  const regles = reglesPourChien({ race: 'dalmatien', poids: 22, age: '3 à 7 ans' }, new Date(2026, 5, 1));
  assert(hasRegle(regles, 'race-urate'),  'dalmatien → urate');
  assert(hasRegle(regles, 'race-cuivre'), 'dalmatien → cuivre');
}

console.log('\n=== Tests regles.js — reglesPourChien : schnauzer nain en décembre ===\n');

{
  // Schnauzer nain en décembre → oxalate + pancréas + diabète + hiver
  const dec = new Date(2026, 11, 1);
  const regles = reglesPourChien({ race: 'schnauzer nain', poids: 7, age: '3 à 7 ans' }, dec);
  assert(hasRegle(regles, 'race-oxalate'),  'schnauzer nain → oxalate');
  assert(hasRegle(regles, 'race-pancreas'), 'schnauzer nain → pancréas');
  assert(hasRegle(regles, 'race-diabete'),  'schnauzer nain → diabète');
  assert(hasRegle(regles, 'saison-hiver'),  'schnauzer nain décembre → hiver');
}

console.log('\n=== Tests regles.js — reglesPourChien : plantes bloquées si traitement ===\n');

{
  const avec = reglesPourChien(
    { race: 'berger allemand', poids: 25, age: '3 à 7 ans', traitements: 'antiparasitaire' },
    new Date(2026, 2, 1)
  );
  assert(!avec.some(r => r.id.startsWith('plante-') && r.id !== 'plante-garde'),
    'traitement → aucune plante active');
  assert(hasRegle(avec, 'plante-garde'),
    'traitement → plante-garde présente');
}
{
  const sans = reglesPourChien(
    { race: 'berger allemand', poids: 25, age: '3 à 7 ans' },
    new Date(2026, 2, 1)
  );
  assert(hasRegle(sans, 'plante-curcuma'),     'sans traitement → curcuma actif (race articulations)');
  assert(!hasRegle(sans, 'plante-garde'),      'sans traitement → plante-garde absente');
}

{
  // Chien avec maladie → plantes bloquées
  const malade = reglesPourChien(
    { race: 'golden retriever', poids: 28, age: '3 à 7 ans', maladies: ['hypothyroïdie'] },
    new Date(2026, 2, 1)
  );
  assert(hasRegle(malade, 'plante-garde'), 'maladie déclarée → plante-garde');
}

console.log('\n=== Tests regles.js — reglesPourChien : mars → mue ===\n');

{
  const mars = new Date(2026, 2, 15);
  const regles = reglesPourChien({ race: 'samoyède', poids: 20, age: '3 à 7 ans' }, mars);
  const printemps = regles.find(r => r.id === 'saison-printemps');
  assert(!!printemps,                                           'mars → saison-printemps présente');
  assert(printemps && printemps.consigneMenu.includes('mue'),   'saison-printemps → consigne mue');
  assert(printemps && printemps.controle && printemps.controle.requiert_omega3,
    'saison-printemps → controle requiert_omega3');
}

console.log('\n=== Tests regles.js — reglesPourChien : senior ===\n');

{
  // Labrador 30 kg, > 7 ans → senior
  const regles = reglesPourChien({ race: 'labrador', poids: 30, age: '7 à 10 ans' }, new Date(2026, 5, 1));
  assert(hasRegle(regles, 'age-senior'), 'labrador 30 kg 7-10 ans → age-senior');
}
{
  // Labrador 30 kg, 3-7 ans → pas senior
  const regles = reglesPourChien({ race: 'labrador', poids: 30, age: '3 à 7 ans' }, new Date(2026, 5, 1));
  assert(!hasRegle(regles, 'age-senior'), 'labrador 30 kg 3-7 ans → pas senior');
}

console.log('\n=== Tests regles.js — reglesPourChien : comportement ===\n');

{
  const regles = reglesPourChien({ comportement: 'anxieux, stressé', poids: 10, age: '3 à 7 ans' }, new Date(2026, 5, 1));
  assert(hasRegle(regles, 'comportement-anxieux'), 'comportement anxieux → règle anxieux');
}
{
  const regles = reglesPourChien({ comportement: 'glouton', poids: 10, age: '3 à 7 ans' }, new Date(2026, 5, 1));
  assert(hasRegle(regles, 'comportement-glouton'), 'comportement glouton → règle glouton');
}

console.log('\n=== Tests regles.js — reglesPourChien : soucis ===\n');

{
  const regles = reglesPourChien(
    { sensibilites: ['selles molles'], poids: 10, age: '3 à 7 ans' },
    new Date(2026, 5, 1)
  );
  assert(hasRegle(regles, 'souci-selles-molles'), 'sensibilite selles molles → souci-selles-molles');
}
{
  const regles = reglesPourChien(
    { digestion: 'Constipation', poids: 10, age: '3 à 7 ans' },
    new Date(2026, 5, 1)
  );
  assert(hasRegle(regles, 'souci-constipation'), 'digestion Constipation → souci-constipation');
}

// ── Résumé ─────────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
