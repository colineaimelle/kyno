'use strict';

// Tests du référentiel compléments (api/_lib/complements.js).
// Cas du brief : Corgi sportif budget élevé, chien sous anticoagulant, chiot, allergie poisson.
// + Tests du filtre post-génération.

const {
  choisirComplements,
  filtrerComplementsRetires,
  filtrerMenuComplements,
  complementsPromptSection,
  RETIRES_RACINES,
} = require('../api/_lib/complements');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}
function hasComplement(auto, id) {
  return auto.some(c => c.id === id);
}

console.log('\n=== choisirComplements — ration ménagère sans allergie ===\n');

{
  const chien = {
    mode_alimentaire: 'ration ménagère',
    allergies: [],
    traitements: 'aucun',
    maladies: [],
    sensibilites: [],
    digestion: '',
  };
  const { auto } = choisirComplements(chien);
  assert(hasComplement(auto, 'cmv'), 'ration ménagère → CMV auto');
  assert(hasComplement(auto, 'huile-poisson'), 'ration ménagère → huile de poisson auto');
  assert(!hasComplement(auto, 'huile-algues'), 'ration ménagère sans allergie → pas huile algues');
  assert(auto.every(c => c.formulation.includes('selon la notice')), 'toutes formulations → "selon la notice"');
  assert(auto.every(c => !c.formulation.includes('calculé par Kyno')), 'aucune mention "calculé par Kyno"');
}

console.log('\n=== choisirComplements — allergie au poisson → huile de microalgues ===\n');

{
  const chienAllergie = {
    mode_alimentaire: 'ration ménagère',
    allergies: ['poisson', 'saumon'],
    traitements: 'aucun',
    maladies: [],
    sensibilites: [],
    digestion: '',
  };
  const { auto } = choisirComplements(chienAllergie);
  assert(hasComplement(auto, 'cmv'), 'allergie poisson → CMV auto');
  assert(hasComplement(auto, 'huile-algues'), 'allergie poisson → huile microalgues auto');
  assert(!hasComplement(auto, 'huile-poisson'), 'allergie poisson → pas huile de poisson');
}

console.log('\n=== choisirComplements — chien sous anticoagulants ===\n');

{
  const chienAnticoag = {
    mode_alimentaire: 'ration ménagère',
    allergies: [],
    traitements: 'anticoagulants (apixaban)',
    maladies: [],
    sensibilites: [],
    digestion: '',
  };
  const { auto } = choisirComplements(chienAnticoag);
  assert(hasComplement(auto, 'cmv'), 'anticoagulants → CMV auto (pas de CI sur CMV)');
  assert(!hasComplement(auto, 'huile-poisson'), 'anticoagulants → pas huile de poisson (CI)');
  assert(!hasComplement(auto, 'huile-algues'), 'anticoagulants → pas huile algues (pas d\'allergie poisson)');
}

console.log('\n=== choisirComplements — croquettes seulement ===\n');

{
  const chienCroquettes = {
    mode_alimentaire: 'croquettes',
    alimentation: ['croquettes'],
    allergies: [],
    traitements: 'aucun',
    maladies: [],
    sensibilites: [],
    digestion: '',
  };
  const { auto } = choisirComplements(chienCroquettes);
  assert(!hasComplement(auto, 'cmv'), 'croquettes → pas de CMV');
  assert(!hasComplement(auto, 'huile-poisson'), 'croquettes → pas d\'huile de poisson');
}

console.log('\n=== choisirComplements — Corgi sportif budget élevé ===\n');

{
  // Corgi = race type chondrodystrophique (dos sensible) ; sportif ; ration ménagère
  // On vérifie surtout que choisirComplements tourne sans erreur et retourne CMV + huile
  const corgiSportif = {
    race: 'corgi',
    mode_alimentaire: 'ration ménagère',
    allergies: [],
    traitements: 'aucun',
    maladies: [],
    sensibilites: [],
    digestion: '',
    activite: 'très actif',
    budget: 'élevé',
    age: '3 à 7 ans',
    poids: '12',
  };
  const { auto } = choisirComplements(corgiSportif);
  assert(hasComplement(auto, 'cmv'), 'Corgi sportif ration ménagère → CMV auto');
  assert(hasComplement(auto, 'huile-poisson'), 'Corgi sportif ration ménagère → huile de poisson auto');
}

console.log('\n=== choisirComplements — selles molles → psyllium ===\n');

{
  const chienSelles = {
    mode_alimentaire: 'croquettes',
    allergies: [],
    traitements: 'aucun',
    maladies: [],
    sensibilites: [],
    digestion: 'Selles molles',
  };
  const { auto } = choisirComplements(chienSelles);
  assert(hasComplement(auto, 'psyllium'), 'selles molles → psyllium auto');
}

console.log('\n=== choisirComplements — condMentions toujours vide ===\n');

{
  const { condMentions } = choisirComplements({
    mode_alimentaire: 'ration ménagère',
    allergies: [],
    traitements: 'aucun',
    maladies: ['arthrose'],
    sensibilites: [],
    digestion: '',
  });
  assert(Array.isArray(condMentions) && condMentions.length === 0, 'condMentions toujours [] (bloqués)');
}

console.log('\n=== filtrerComplementsRetires — termes retirés ===\n');

{
  const texteAvec = "La glucosamine peut aider les articulations. L'huile de poisson est recommandée. La biotine améliore le pelage.";
  const filtre = filtrerComplementsRetires(texteAvec);
  assert(!filtre.includes('glucosamine'), 'glucosamine retirée du texte');
  assert(!filtre.includes('biotine'), 'biotine retirée du texte');
  assert(filtre.includes('huile de poisson'), 'huile de poisson conservée (non retirée)');
}

{
  const texteNeg = "Ne jamais donner de glucosamine sans avis vétérinaire. On peut essayer la canneberge pour améliorer la santé urinaire.";
  const filtre = filtrerComplementsRetires(texteNeg);
  assert(filtre.includes('glucosamine'), 'négation "jamais" → glucosamine conservée');
  assert(!filtre.includes('canneberge'), 'canneberge sans négation → retirée');
}

{
  assert(filtrerComplementsRetires(null) === null, 'null → null');
  assert(filtrerComplementsRetires('') === '', 'vide → vide');
}

console.log('\n=== filtrerMenuComplements — JSON menu ===\n');

{
  const menuData = {
    chiens: [{
      chien_id: 'abc',
      recette: {
        ingredients: [
          { name: 'dinde hachée', qty: '80 g' },
          { name: 'glucosamine', qty: '500 mg' },
          { name: 'CMV adulte', qty: 'selon la notice' },
        ],
      },
      ingredients_grammes_crus: [
        { name: 'dinde hachée', qty_g_jour: 160, kcal_100g: 170 },
        { name: 'coenzyme Q10', qty_g_jour: 1, kcal_100g: 0 },
        { name: 'CMV adulte', qty_g_jour: 0, kcal_100g: 0 },
      ],
    }],
  };
  filtrerMenuComplements(menuData);
  const noms = menuData.chiens[0].recette.ingredients.map(i => i.name);
  const nomsIG = menuData.chiens[0].ingredients_grammes_crus.map(i => i.name);
  assert(!noms.includes('glucosamine'), 'glucosamine retirée des ingredients recette');
  assert(noms.includes('dinde hachée'), 'dinde hachée conservée');
  assert(noms.includes('CMV adulte'), 'CMV adulte conservé (pas retiré)');
  assert(!nomsIG.includes('coenzyme Q10'), 'coenzyme Q10 retiré de ingredients_grammes_crus');
  assert(nomsIG.includes('dinde hachée'), 'dinde hachée conservée dans IG');
}

console.log('\n=== complementsPromptSection ===\n');

{
  const choisis = choisirComplements({ mode_alimentaire: 'croquettes', allergies: [], traitements: 'aucun', maladies: [], sensibilites: [], digestion: '' });
  const section = complementsPromptSection(choisis);
  assert(section.includes('aucun complément'), 'section vide → "aucun complément"');
  assert(!section.toLowerCase().includes('kyno calcule'), 'pas d\'affirmation "kyno calcule" dans section vide');
  assert(section.includes('glucosamine'), 'section liste les compléments interdits');
}
{
  const choisis = choisirComplements({ mode_alimentaire: 'ration ménagère', allergies: [], traitements: 'aucun', maladies: [], sensibilites: [], digestion: '' });
  const section = complementsPromptSection(choisis);
  assert(section.includes('CMV'), 'section auto → CMV présent');
  assert(section.includes('selon la notice'), '"selon la notice" dans section auto');
}

console.log('\n=== RETIRES_RACINES exporté ===\n');

assert(Array.isArray(RETIRES_RACINES), 'RETIRES_RACINES est un tableau');
assert(RETIRES_RACINES.includes('glucosamine'), 'RETIRES_RACINES contient glucosamine');
assert(RETIRES_RACINES.includes('biotine'), 'RETIRES_RACINES contient biotine');
assert(RETIRES_RACINES.includes('canneberge'), 'RETIRES_RACINES contient canneberge');

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
