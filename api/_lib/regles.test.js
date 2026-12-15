'use strict';

const { reglesPourChien, resoudreConflits, matchRace, normaliserRace, saisonDuMois } = require('./regles');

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
  const regles = reglesPourChien({ race: 'labrador', poids: 20, age: '3 à 7 ans', activite: 'actif' }, dec);
  assert(hasRegle(regles, 'saison-hiver'),       'décembre + actif → saison-hiver');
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
  // Schnauzer nain en décembre → oxalate + pancréas + diabète
  const dec = new Date(2026, 11, 1);
  const regles = reglesPourChien({ race: 'schnauzer nain', poids: 7, age: '3 à 7 ans' }, dec);
  assert(hasRegle(regles, 'race-oxalate'),  'schnauzer nain → oxalate');
  assert(hasRegle(regles, 'race-pancreas'), 'schnauzer nain → pancréas');
  assert(hasRegle(regles, 'race-diabete'),  'schnauzer nain → diabète');
  assert(!hasRegle(regles, 'saison-hiver'), 'schnauzer nain sédentaire → pas de hiver-boost');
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

console.log('\n=== Tests regles.js — plantes : adulte-toujours (curcuma + gingembre) ===\n');

{
  // Labrador adulte sans traitement → curcuma ET gingembre (adulte-toujours)
  const adulte = reglesPourChien(
    { race: 'labrador', poids: 28, age: '3 à 7 ans' },
    new Date(2026, 2, 1)
  );
  assert(hasRegle(adulte, 'plante-curcuma'), 'adulte sans traitement → curcuma actif');
  assert(hasRegle(adulte, 'plante-gingembre'), 'adulte sans traitement → gingembre actif');
  const curcuma = adulte.find(r => r.id === 'plante-curcuma');
  assert(curcuma && !curcuma.consigneMenu.includes('avec un peu de poivre noir'), 'curcuma → "avec un peu de poivre noir" retiré de la consigne');
  assert(curcuma && !curcuma.consigneMenu.includes('soutien articulaire'), 'curcuma → "soutien articulaire" retiré de la consigne');
}

{
  // Chiot → ni curcuma ni gingembre
  const chiot = reglesPourChien(
    { race: 'labrador', poids: 8, age: 'moins de 6 mois' },
    new Date(2026, 2, 1)
  );
  assert(!hasRegle(chiot, 'plante-curcuma'), 'chiot → pas de curcuma');
  assert(!hasRegle(chiot, 'plante-gingembre'), 'chiot → pas de gingembre');
}

{
  // Schnauzer nain (race oxalate) → pas de curcuma, gingembre OK
  const schnauzer = reglesPourChien(
    { race: 'schnauzer nain', poids: 7, age: '3 à 7 ans' },
    new Date(2026, 2, 1)
  );
  assert(!hasRegle(schnauzer, 'plante-curcuma'), 'schnauzer nain (oxalate) → pas de curcuma');
  assert(hasRegle(schnauzer, 'plante-gingembre'), 'schnauzer nain → gingembre OK (pas de garde oxalate)');
}

{
  // Haleine déclarée → vet orientation, pas de consigneMenu persil
  const haleine = reglesPourChien(
    { race: 'labrador', poids: 28, age: '3 à 7 ans',
      observations: [{ texte: 'mauvaise haleine' }] },
    new Date(2026, 2, 1)
  );
  assert(hasRegle(haleine, 'plante-persil'), 'haleine déclarée → règle plante-persil présente');
  const persil = haleine.find(r => r.id === 'plante-persil');
  assert(persil && !persil.consigneMenu, 'plante-persil → consigneMenu null (plus de suggestion)');
  assert(persil && persil.conseilProprietaire && persil.conseilProprietaire.includes('vétérinaire'),
    'plante-persil → conseilProprietaire → vétérinaire');
}

{
  // Nausées déclarées → règle gingembre-nausees (vet message), gingembre adulte-toujours aussi actif
  const nausees = reglesPourChien(
    { race: 'labrador', poids: 28, age: '3 à 7 ans',
      observations: [{ texte: 'nausées en voiture' }] },
    new Date(2026, 2, 1)
  );
  assert(hasRegle(nausees, 'plante-gingembre-nausees'), 'nausées → plante-gingembre-nausees présente');
  const gingNausee = nausees.find(r => r.id === 'plante-gingembre-nausees');
  assert(gingNausee && !gingNausee.consigneMenu, 'gingembre-nausees → pas de consigneMenu');
  assert(gingNausee && gingNausee.conseilProprietaire && gingNausee.conseilProprietaire.includes('vétérinaire'),
    'gingembre-nausees → orientation vétérinaire');
  assert(hasRegle(nausees, 'plante-gingembre'), 'nausées + adulte → gingembre adulte-toujours aussi actif');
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

console.log('\n=== Tests regles.js — saison-hiver conditionnel ===\n');

{
  const dec = new Date(2026, 11, 1);
  // Actif → règle émise
  const actif = reglesPourChien({ race: 'labrador', poids: 25, age: '3 à 7 ans', activite: 'actif' }, dec);
  assert(hasRegle(actif, 'saison-hiver'), 'labrador actif décembre → saison-hiver');

  // Très actif → règle émise
  const tresActif = reglesPourChien({ race: 'labrador', poids: 25, age: '3 à 7 ans', activite: 'très actif' }, dec);
  assert(hasRegle(tresActif, 'saison-hiver'), 'labrador très actif décembre → saison-hiver');

  // Sédentaire → règle absente
  const sed = reglesPourChien({ race: 'labrador', poids: 25, age: '3 à 7 ans', activite: 'sédentaire' }, dec);
  assert(!hasRegle(sed, 'saison-hiver'), 'labrador sédentaire décembre → pas de saison-hiver');

  // Environnement extérieur → règle émise même sans activite
  const ext = reglesPourChien({ poids: 15, age: '3 à 7 ans', environnement: 'extérieur' }, dec);
  assert(hasRegle(ext, 'saison-hiver'), 'environnement extérieur décembre → saison-hiver');

  // Contrôle hiver_boost_kcal présent dans la règle
  const r = actif.find(r => r.id === 'saison-hiver');
  assert(r && r.controle && r.controle.hiver_boost_kcal, 'saison-hiver → controle.hiver_boost_kcal true');
}

console.log('\n=== Tests regles.js — resoudreConflits ===\n');

{
  const dec = new Date(2026, 11, 1);

  // Labrador actif (pas de restriction graisse) → "lipides" dans le prompt
  const labActif = reglesPourChien({ race: 'labrador', poids: 25, age: '3 à 7 ans', activite: 'actif' }, dec);
  const rHiverLab = labActif.find(r => r.id === 'saison-hiver');
  assert(rHiverLab && rHiverLab.consigneMenu.includes('lipides'),
    'labrador actif décembre → consigne "lipides"');
  assert(rHiverLab && !rHiverLab.consigneMenu.includes('féculents'),
    'labrador actif décembre → pas "féculents"');

  // Berger allemand actif (race-digestion-sensible) → "féculents", pas "lipides"
  const baActif = reglesPourChien({ race: 'berger allemand', poids: 30, age: '3 à 7 ans', activite: 'actif' }, dec);
  const rHiverBa = baActif.find(r => r.id === 'saison-hiver');
  assert(rHiverBa, 'berger allemand actif décembre → saison-hiver présente');
  assert(rHiverBa && rHiverBa.consigneMenu.includes('féculents'),
    'berger allemand actif décembre → conflit résolu : "féculents"');
  assert(rHiverBa && !rHiverBa.consigneMenu.includes('lipides'),
    'berger allemand actif décembre → "lipides" absent du prompt');

  // resoudreConflits ne mute pas la règle originale dans REGLES
  const { REGLES } = require('./regles');
  const original = REGLES.find(r => r.id === 'saison-hiver');
  assert(original.consigneMenu.includes('lipides'), 'règle originale REGLES non mutée');

  // resoudreConflits appelé directement
  const fakeRegles = [
    { id: 'race-pancreas', consigneMenu: 'viandes maigres' },
    { id: 'saison-hiver', consigneMenu: "lipides. Servir tiède." },
  ];
  const resolus = resoudreConflits(fakeRegles);
  assert(!resolus.find(r => r.id === 'saison-hiver').consigneMenu.includes('lipides'),
    'resoudreConflits(race-pancreas+hiver) → lipides remplacé');
  assert(resolus.find(r => r.id === 'saison-hiver').consigneMenu.includes('féculents'),
    'resoudreConflits(race-pancreas+hiver) → féculents présent');
  // Pas de conflit → liste inchangée (même référence)
  const sansPancreas = [{ id: 'saison-hiver', consigneMenu: 'lipides' }];
  assert(resoudreConflits(sansPancreas) === sansPancreas, 'sans conflit → liste retournée telle quelle');
}

console.log('\n=== Tests — enrichissement foyer.environnement ===\n');

{
  const dec = new Date(2026, 11, 1);
  const chienBrut = { race: 'labrador', poids: 25, age: '3 à 7 ans' }; // activite vide, environnement absent

  // Sans enrichissement → saison-hiver absente (ni actif, ni extérieur)
  const sansEnv = reglesPourChien(chienBrut, dec);
  assert(!hasRegle(sansEnv, 'saison-hiver'), 'chien brut sans activite/environnement → pas saison-hiver');

  // Simulation de genererMenuFoyer : { ...chienBrut, environnement: foyer.environnement }
  const foyer = { environnement: 'extérieur' };
  const env = (foyer && foyer.environnement) || '';
  const chienEnrichi = env ? Object.assign({}, chienBrut, { environnement: env }) : chienBrut;
  const avecEnv = reglesPourChien(chienEnrichi, dec);
  assert(hasRegle(avecEnv, 'saison-hiver'), 'chien enrichi avec foyer.environnement=extérieur → saison-hiver');

  // foyer sans environnement → chien brut inchangé
  const foyerSansEnv = {};
  const envVide = (foyerSansEnv && foyerSansEnv.environnement) || '';
  const chienInchange = envVide ? Object.assign({}, chienBrut, { environnement: envVide }) : chienBrut;
  assert(chienInchange === chienBrut, 'foyer sans environnement → référence originale inchangée');
}

// ── Résumé ─────────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
