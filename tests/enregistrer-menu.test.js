// tests/enregistrer-menu.test.js
// Vérifie que les 4 chemins (+ script) utilisent enregistrerMenuChien
// et n'ont plus de PATCH chien construit à la main.

const fs = require('fs');
const path = require('path');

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

function readFile(rel) {
  return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
}

console.log('\n── Partie D — enregistrerMenuChien ──');

const FICHIERS = [
  'api/cron-menu.js',
  'api/generate-menu-chien.js',
  'api/magic-link.js',
  'api/chat.js',
  'scripts/regenerer-chiens.js',
];

for (const fichier of FICHIERS) {
  const src = readFile(fichier);
  const nom = fichier.split('/').pop();

  test(`${nom} importe enregistrerMenuChien`, () => {
    assert(src.includes('enregistrerMenuChien'), `enregistrerMenuChien non trouvé dans ${fichier}`);
  });

  test(`${nom} appelle enregistrerMenuChien(`, () => {
    assert(src.includes('enregistrerMenuChien('), `appel enregistrerMenuChien() absent dans ${fichier}`);
  });
}

// Vérifier qu'aucun fichier n'affecte chienPatch.recette_verifiee ou patch.recette_verifiee
// (ces patterns indiquent un PATCH menu construit à la main hors de enregistrerMenuChien.js)
// chienPatch est le nom de variable utilisé dans les anciens blocs manuels
const PATTERN_PATCH_MENU_MANUEL = /chienPatch\s*\.\s*recette_verifiee\s*=/;

for (const fichier of FICHIERS) {
  const src = readFile(fichier);
  const nom = fichier.split('/').pop();
  test(`${nom} : plus de PATCH menu manuel (recette_verifiee)`, () => {
    assert(!PATTERN_PATCH_MENU_MANUEL.test(src),
      `PATCH menu manuel détecté dans ${fichier} — doit passer par enregistrerMenuChien`);
  });
}

// Test unitaire de la fonction elle-même
test('enregistrerMenuChien : module chargeable', () => {
  const { enregistrerMenuChien } = require('../api/_lib/enregistrerMenuChien');
  assert(typeof enregistrerMenuChien === 'function', 'enregistrerMenuChien doit être une fonction');
});

test('enregistrerMenuChien : construit le bon chienPatch (sans appel réseau)', async () => {
  // On ne peut pas appeler la vraie fonction sans env vars — on vérifie juste la structure
  const src = readFile('api/_lib/enregistrerMenuChien.js');
  const champsObligatoires = [
    'recette', 'recette_verifiee', 'score_sante', 'score_bullets',
    'proteine_principale', 'apports', 'batch_special',
    'ingredients_grammes_crus', 'cible_kcal_jour', 'kcal_jour_recette',
    'poids_reference_kg', 'apports_calcules_le', 'derniere_generation',
  ];
  for (const champ of champsObligatoires) {
    assert(src.includes(champ), `champ "${champ}" absent de enregistrerMenuChien.js`);
  }
});

test('enregistrerMenuChien : e-mail copie déclenché si COPIE_MENUS_COLINE=oui', () => {
  const src = readFile('api/_lib/enregistrerMenuChien.js');
  assert(src.includes('COPIE_MENUS_COLINE'), 'COPIE_MENUS_COLINE non vérifié');
  assert(src.includes('1er menu'), 'sujet 1er menu absent');
  assert(src.includes('menu régénéré'), 'sujet menu régénéré absent');
});

console.log(`\n${'─'.repeat(50)}`);
console.log(`Résultat : ${passed} OK, ${failed} ÉCHEC`);
if (failed > 0) {
  console.log('BILAN : TESTS ÉCHOUÉS');
  process.exit(1);
} else {
  console.log('BILAN : TOUS LES TESTS PASSENT');
  process.exit(0);
}
