'use strict';

const { chercherRace, resolveRaces, alertePoids, factsRace, estFamille } = require('../api/_lib/races');
const { reglesPourChien, matchRacesReconnues } = require('../api/_lib/regles');

let passed = 0, failed = 0;

function assert(condition, message) {
  if (condition) { console.log(`  ✓  ${message}`); passed++; }
  else           { console.error(`  ✗  ${message}`); failed++; }
}

// ── chercherRace ──────────────────────────────────────────────────────────────

console.log('\n=== chercherRace ===\n');

assert(chercherRace('Chihuahua')?.nom === 'Chihuahua',                        'Chihuahua exact');
assert(chercherRace('chiwawa')?.nom === 'Chihuahua',                           'chiwawa → Chihuahua');
assert(chercherRace('labrador')?.nom === 'Labrador Retriever',                 'labrador → Labrador Retriever');
assert(chercherRace('golden')?.nom === 'Golden Retriever',                     'golden → Golden Retriever');
assert(chercherRace('berger allemand')?.nom === 'Berger Allemand',             'berger allemand exact');
assert(chercherRace('Berger Allemand')?.nom === 'Berger Allemand',             'Berger Allemand (casse)');
assert(chercherRace('berger des pyrenees')?.nom === 'Berger des Pyrénées',     'berger des pyrenees (sans accents)');
assert(chercherRace('berger des pirénées')?.nom === 'Berger des Pyrénées',     'berger des pirénées (faute)');
assert(chercherRace('mittelspitz')?.nom === 'Spitz Moyen',                     'mittelspitz → Spitz Moyen');
assert(chercherRace('weimaranaire')?.nom === 'Braque de Weimar',               'weimaranaire (faute volontaire conservée)');
assert(chercherRace('american akita')?.nom === 'Akita Américain',              'american akita → Akita Américain');
assert(chercherRace('grand akita')?.nom === 'Akita Américain',                 'grand akita → Akita Américain');
assert(chercherRace('akita inu')?.nom === 'Akita (Akita Inu)',                 'akita inu → Akita (Akita Inu)');
assert(chercherRace('mini bull')?.nom === 'Bull Terrier Miniature',            'mini bull → Bull Terrier Miniature');
assert(chercherRace('bull-terrier')?.nom === 'Bull Terrier',                   'bull-terrier → Bull Terrier (standard)');
assert(chercherRace('bull terrier miniature')?.nom === 'Bull Terrier Miniature','bull terrier miniature exact');
assert(chercherRace('terrier') === null,                                        'terrier seul → null (famille)');
assert(chercherRace('berger') === null,                                         'berger seul → null (famille)');
assert(chercherRace('schnauzer') === null,                                      'schnauzer seul → null (famille)');
assert(chercherRace('race inconnue') === null,                                  'race inconnue → null');

// Nouvelles races
assert(chercherRace('Welsh Corgi Cardigan')?.nom === 'Welsh Corgi Cardigan',   'Welsh Corgi Cardigan');
assert(chercherRace('Welsh Corgi Pembroke')?.nom === 'Welsh Corgi Pembroke',   'Welsh Corgi Pembroke (renommé)');
assert(chercherRace('Basset Fauve de Bretagne')?.nom === 'Basset Fauve de Bretagne', 'Basset Fauve de Bretagne');
assert(chercherRace('Basset Artésien Normand')?.nom === 'Basset Artésien Normand',   'Basset Artésien Normand');
assert(chercherRace('Teckel Kaninchen')?.nom === 'Teckel Kaninchen',           'Teckel Kaninchen');

// ── estFamille ────────────────────────────────────────────────────────────────

console.log('\n=== estFamille ===\n');

assert(estFamille('terrier'),              '"terrier" est une famille');
assert(estFamille('berger'),               '"berger" est une famille');
assert(estFamille('basset'),               '"basset" est une famille');
assert(estFamille('corgi'),                '"corgi" est une famille');
assert(!estFamille('berger allemand'),     '"berger allemand" n\'est pas une famille');
assert(!estFamille('labrador'),            '"labrador" n\'est pas une famille');

// ── resolveRaces ──────────────────────────────────────────────────────────────

console.log('\n=== resolveRaces ===\n');

{
  const r = resolveRaces('chiwawa');
  assert(Array.isArray(r) && r.length === 1 && r[0] === 'Chihuahua', 'chiwawa → ["Chihuahua"]');
}
{
  const r = resolveRaces('terrier');
  assert(Array.isArray(r) && r.length === 0, 'terrier seul → []');
}
{
  const r = resolveRaces('berger');
  assert(Array.isArray(r) && r.length === 0, 'berger seul → []');
}
{
  const r = resolveRaces('croisé labrador berger allemand');
  assert(Array.isArray(r) && r.length === 2, 'croisé labrador berger allemand → 2 races');
  assert(r.includes('Labrador Retriever'), '...contient Labrador Retriever');
  assert(r.includes('Berger Allemand'),    '...contient Berger Allemand');
}
{
  const r = resolveRaces('race inconnue');
  assert(Array.isArray(r) && r.length === 0, 'race inconnue → []');
}
{
  const r = resolveRaces('xyzabc123');
  assert(r === null, 'inconnu → null');
}
{
  const r = resolveRaces('bull terrier');
  assert(Array.isArray(r) && r[0] === 'Bull Terrier', '"bull terrier" → Bull Terrier (standard)');
}
{
  const r = resolveRaces('mini bull');
  assert(Array.isArray(r) && r[0] === 'Bull Terrier Miniature', '"mini bull" → Bull Terrier Miniature');
}

// ── alertePoids ───────────────────────────────────────────────────────────────

console.log('\n=== alertePoids ===\n');

{
  const entry = chercherRace('Berger des Pyrénées');
  const alerte = alertePoids(entry, 70, '3 à 7 ans');
  assert(alerte !== null, 'Berger des Pyrénées 70 kg → alerte (> 130% de 15 kg)');
  assert(typeof alerte.message === 'string', '...alerte.message est une string');
  assert(alerte.suggestion && alerte.suggestion.includes('Montagne des Pyrénées'), '...suggestion Montagne des Pyrénées');
}
{
  const entry = chercherRace('Berger des Pyrénées');
  const alerte = alertePoids(entry, 12, '3 à 7 ans');
  assert(alerte === null, 'Berger des Pyrénées 12 kg → pas d\'alerte');
}
{
  const entry = chercherRace('Berger des Pyrénées');
  const alerte = alertePoids(entry, 70, 'moins de 6 mois');
  assert(alerte === null, 'chiot → jamais d\'alerte');
}
{
  const entry = chercherRace('Chihuahua');
  // Très petit : seuil haut = 150% × 3 = 4.5 kg
  assert(alertePoids(entry, 4, '3 à 7 ans') === null,  'Chihuahua 4 kg → pas d\'alerte (< 150% de 3)');
  assert(alertePoids(entry, 5, '3 à 7 ans') !== null,  'Chihuahua 5 kg → alerte (> 150% de 3)');
  assert(alertePoids(entry, 0.5, '3 à 7 ans') !== null,'Chihuahua 0.5 kg → alerte basse (< 70% de 1)');
}
{
  // Saint-Bernard : no_max → jamais d'alerte haute
  const entry = chercherRace('Saint-Bernard');
  assert(alertePoids(entry, 200, '3 à 7 ans') === null, 'Saint-Bernard 200 kg → pas d\'alerte haute (no_max)');
  assert(alertePoids(entry, 20, '3 à 7 ans') !== null,  'Saint-Bernard 20 kg → alerte basse (< 70% de 54)');
}
{
  // Mastiff Anglais : no_max
  const entry = chercherRace('mastiff');
  assert(alertePoids(entry, 150, '3 à 7 ans') === null, 'Mastiff 150 kg → pas d\'alerte haute (no_max)');
}
{
  // Teckel Standard : plafond normal à 9 kg → alerte > 130% de 9 = 11.7 kg
  const entry = chercherRace('Teckel Standard');
  assert(alertePoids(entry, 11, '3 à 7 ans') === null,  'Teckel Standard 11 kg → pas d\'alerte (< 130% de 9)');
  assert(alertePoids(entry, 12, '3 à 7 ans') !== null,  'Teckel Standard 12 kg → alerte (> 130% de 9)');
}

// ── factsRace ─────────────────────────────────────────────────────────────────

console.log('\n=== factsRace ===\n');

{
  const facts = factsRace('Berger des Pyrénées');
  assert(typeof facts === 'string' && facts.length > 0, 'factsRace non vide');
  assert(facts.includes('Berger des Pyrénées'), 'factsRace contient le nom');
  assert(facts.includes('7') && facts.includes('15'), 'factsRace contient la fourchette (7–15)');
  assert(facts.includes('petit'), 'factsRace contient le gabarit');
}
{
  const facts = factsRace('Chihuahua');
  assert(facts.includes('très petit'), 'Chihuahua → gabarit très petit');
}
{
  assert(factsRace('RaceInexistante') === '', 'race inexistante → chaîne vide');
}

// ── reglesPourChien avec races_reconnues ────────────────────────────────────

console.log('\n=== reglesPourChien : races_reconnues ===\n');

function hasRegle(regles, id) { return regles.some(r => r.id === id); }

{
  const date = new Date(2026, 5, 1);
  // "terrier" seul avec races_reconnues vide → aucune règle cuivre
  const regles = reglesPourChien({ race: 'terrier', races_reconnues: [], poids: 10, age: '3 à 7 ans' }, date);
  assert(!hasRegle(regles, 'race-cuivre'), 'races_reconnues [] → aucune règle cuivre');
}
{
  const date = new Date(2026, 5, 1);
  // "berger" seul avec races_reconnues vide → aucune règle articulations
  const regles = reglesPourChien({ race: 'berger', races_reconnues: [], poids: 25, age: '3 à 7 ans' }, date);
  assert(!hasRegle(regles, 'race-articulations'), 'races_reconnues [] → aucune règle articulations');
}
{
  const date = new Date(2026, 5, 1);
  // Chihuahua via races_reconnues → hypoglycémie
  const regles = reglesPourChien({ race: 'chiwawa', races_reconnues: ['Chihuahua'], poids: 2, age: '3 à 7 ans' }, date);
  assert(hasRegle(regles, 'race-hypoglycemie'), 'races_reconnues [Chihuahua] → hypoglycémie');
}
{
  const date = new Date(2026, 5, 1);
  // Sans races_reconnues → comportement legacy (substring)
  const regles = reglesPourChien({ race: 'labrador', poids: 30, age: '3 à 7 ans' }, date);
  assert(hasRegle(regles, 'race-articulations'), 'sans races_reconnues → legacy matchRace ok');
}

// ── matchRacesReconnues ───────────────────────────────────────────────────────

console.log('\n=== matchRacesReconnues ===\n');

assert(matchRacesReconnues(['Chihuahua'], ['chihuahua','yorkshire']),           'Chihuahua → match chihuahua');
assert(!matchRacesReconnues([], ['chihuahua']),                                 '[] → false');
assert(!matchRacesReconnues(['Labrador Retriever'], ['chihuahua']),             'Labrador ≠ chihuahua');
assert(matchRacesReconnues(['Berger Allemand'], ['berger allemand']),           'Berger Allemand → match berger allemand');

// ── Résumé ────────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
