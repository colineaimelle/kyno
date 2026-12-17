// tests/cadre-sante-etape2.test.js
'use strict';

// Tests pour l'étape 2 du cadre santé :
// - computeStatutChien : statut correct selon gestation, maladie, âge
// - estChiotAge : détection chiot selon tranche + mois + race
// - getSeuilAdulte : seuil correct par gabarit

const { computeStatutChien, computeDateReprise, estChiotAge, getSeuilAdulte } = require('../api/_lib/statutChien');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log('  ✓  ' + message);
    passed++;
  } else {
    console.error('  ✗  ' + message);
    failed++;
  }
}

console.log('\n=== Tests cadre santé étape 2 ===\n');

// ── getSeuilAdulte ────────────────────────────────────────────────────────────
console.log('1. getSeuilAdulte');
{
  assert(getSeuilAdulte('') === 18,          'croisé/vide → 18 mois (prudence)');
  assert(getSeuilAdulte('race inconnue xyz') === 18, 'race non reconnue → 18 mois');
  assert(getSeuilAdulte('Labrador') === 18,  'Labrador (grand) → 18 mois');
  assert(getSeuilAdulte('Chihuahua') === 12, 'Chihuahua (très petit) → 12 mois');
  assert(getSeuilAdulte('Caniche Toy') === 12, 'Caniche Toy (très petit) → 12 mois');
  assert(getSeuilAdulte('Dogue Allemand') === 18, 'Dogue Allemand (géant) → 18 mois');
}

// ── estChiotAge ───────────────────────────────────────────────────────────────
console.log('\n2. estChiotAge');
{
  assert(estChiotAge('moins de 6 mois', null, ''),  '"moins de 6 mois" → chiot');
  assert(estChiotAge('6 mois à 1 an', null, ''),    '"6 mois à 1 an" → chiot');
  assert(!estChiotAge('3 à 7 ans', null, ''),       '"3 à 7 ans" → adulte');
  assert(!estChiotAge('1 à 3 ans', null, ''),       '"1 à 3 ans" sans mois → adulte (prudence)');
  assert(estChiotAge('1 à 3 ans', 10, 'Labrador'),  '"1 à 3 ans" + 10 mois + Labrador → chiot');
  assert(!estChiotAge('1 à 3 ans', 20, 'Labrador'), '"1 à 3 ans" + 20 mois + Labrador → adulte');
  assert(estChiotAge('1 à 3 ans', 14, 'Labrador'),  '"1 à 3 ans" + 14 mois + Labrador → chiot (< 18)');
  assert(!estChiotAge('1 à 3 ans', 14, 'Chihuahua'),'"1 à 3 ans" + 14 mois + Chihuahua → adulte (> 12)');
  assert(estChiotAge('1 à 3 ans', 11, 'Chihuahua'), '"1 à 3 ans" + 11 mois + Chihuahua → chiot (< 12)');
}

// ── computeStatutChien ────────────────────────────────────────────────────────
console.log('\n3. computeStatutChien');
{
  // Adulte sain
  assert(computeStatutChien({ age: '3 à 7 ans', race: 'Labrador', gestation: 'non' }, [], null) === 'actif',
    'adulte sain → actif');

  // Gestation prioritaire sur maladie
  assert(computeStatutChien({ age: '3 à 7 ans', gestation: 'gestante' }, ['arthrose'], 'Metacam') === 'pause_gestation',
    'gestante + maladie → pause_gestation (gestation prioritaire)');

  // Allaitement
  assert(computeStatutChien({ age: '3 à 7 ans', gestation: 'allaitante' }, [], null) === 'pause_gestation',
    'allaitante → pause_gestation');

  // Maladie seule
  assert(computeStatutChien({ age: '3 à 7 ans', gestation: 'non' }, ['hypothyroïdie'], null) === 'pause_sante',
    'maladie diagnostiquée → pause_sante');

  // Traitement seul (sans maladie déclarée)
  assert(computeStatutChien({ age: '3 à 7 ans', gestation: 'non' }, [], 'Metacam') === 'pause_sante',
    'traitement seul → pause_sante');

  // Chiot évident
  assert(computeStatutChien({ age: 'moins de 6 mois', gestation: null }, [], null) === 'pause_chiot',
    '"moins de 6 mois" → pause_chiot');

  assert(computeStatutChien({ age: '6 mois à 1 an', gestation: 'non' }, [], null) === 'pause_chiot',
    '"6 mois à 1 an" → pause_chiot');

  // Chiot via age_mois
  assert(computeStatutChien({ age: '1 à 3 ans', age_mois: 10, race: 'Labrador', gestation: null }, [], null) === 'pause_chiot',
    '1 à 3 ans, 10 mois, Labrador → pause_chiot');

  // Adulte détecté via age_mois
  assert(computeStatutChien({ age: '1 à 3 ans', age_mois: 20, race: 'Labrador', gestation: null }, [], null) === 'actif',
    '1 à 3 ans, 20 mois, Labrador → actif');

  // Pas de gestation pour non stérilisée mais non renseignée
  assert(computeStatutChien({ age: '3 à 7 ans', gestation: null }, [], null) === 'actif',
    'gestation null → actif (non renseigné)');
}

// ── computeDateReprise ────────────────────────────────────────────────────────
console.log('\n4. computeDateReprise');
{
  // Non-chiot : pas de date
  assert(computeDateReprise({ age: '3 à 7 ans' }, 'actif') === null,  'actif → date_reprise null');
  assert(computeDateReprise({ age: '3 à 7 ans' }, 'pause_sante') === null, 'pause_sante → date_reprise null');
  assert(computeDateReprise({ age: '3 à 7 ans' }, 'pause_gestation') === null, 'pause_gestation → date_reprise null');

  // Chiot sans age_mois → null
  assert(computeDateReprise({ age: 'moins de 6 mois', race: 'Labrador' }, 'pause_chiot') === null,
    'pause_chiot sans age_mois → null');

  // Chiot avec age_mois → date future
  const reprise = computeDateReprise({ age: '1 à 3 ans', age_mois: 10, race: 'Labrador' }, 'pause_chiot');
  assert(reprise !== null, 'pause_chiot + age_mois → date non-null');
  assert(typeof reprise === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reprise), 'date au format YYYY-MM-DD');
  const nbMoisRestants = Math.round((new Date(reprise) - new Date()) / (30.5 * 86400000));
  assert(nbMoisRestants >= 7 && nbMoisRestants <= 9, `mois restants ≈ 8 (Labrador seuil 18, âge 10) : ${nbMoisRestants}`);

  // Déjà adulte → null
  assert(computeDateReprise({ age: '1 à 3 ans', age_mois: 20, race: 'Labrador' }, 'pause_chiot') === null,
    'pause_chiot mais âge ≥ seuil → null');
}

console.log('\n' + '─'.repeat(40));
console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
if (failed > 0) process.exit(1);
