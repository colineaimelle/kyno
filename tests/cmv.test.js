'use strict';

const {
  choisirProduitCMV,
  calculerDoseCMV,
  grammesViandePoisson,
  doseCMVForMenu,
  injecterDoseCMV,
  PRODUIT_LABELS,
} = require('../api/_lib/cmv');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

console.log('\n=== calculerDoseCMV — doses (notice Vit\'i5) ===\n');

assert(calculerDoseCMV(155) === 5,  '155 g → 5 ml');
assert(calculerDoseCMV(250) === 10, '250 g → 10 ml');
assert(calculerDoseCMV(400) === 15, '400 g → 15 ml');
assert(calculerDoseCMV(0)   === 5,  '0 g → minimum 5 ml');
assert(calculerDoseCMV(-1)  === 5,  'négatif → minimum 5 ml');
assert(calculerDoseCMV(100) === 5,  '100 g → 5 ml (arrondi bas)');
assert(calculerDoseCMV(600) === 25, '600 g → 25 ml');

console.log('\n=== choisirProduitCMV ===\n');

{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  assert(choisirProduitCMV(chien) === 'orange', 'ration ménagère < 8 ans → orange');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '9 ans', traitements: 'aucun', maladies: [] };
  assert(choisirProduitCMV(chien) === 'senior', '9 ans 100% maison → senior (Bleu)');
}
{
  const chien = { mode_alimentaire: 'ration mixte', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  assert(choisirProduitCMV(chien) === 'rouge', 'ration mixte → rouge');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: ['insuffisance rénale'] };
  assert(choisirProduitCMV(chien) === null, 'insuffisance rénale → null (vétérinaire)');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'anticoagulants', maladies: [] };
  assert(choisirProduitCMV(chien) === null, 'traitement → null (vétérinaire)');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: 'moins de 6 mois', traitements: 'aucun', maladies: [] };
  assert(choisirProduitCMV(chien) === 'orange', 'chiot (< 6 mois) → orange (< 8 ans)');
}

console.log('\n=== doseCMVForMenu ===\n');

{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const texte = doseCMVForMenu(chien, 155);
  assert(texte.includes("Vit'i5 Orange"), "155 g → Vit'i5 Orange");
  assert(texte.includes('5 ml par jour'), '155 g → 5 ml');
  assert(texte.includes('≈ 4 g'), '155 g → ≈ 4 g');
  assert(texte.includes('ne pas cuire'), 'inclut consigne température');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const texte = doseCMVForMenu(chien, 250);
  assert(texte.includes('10 ml par jour'), '250 g → 10 ml');
  assert(texte.includes('≈ 8 g'), '250 g → ≈ 8 g');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const texte = doseCMVForMenu(chien, 400);
  assert(texte.includes('15 ml par jour'), '400 g → 15 ml');
  assert(texte.includes('≈ 12 g'), '400 g → ≈ 12 g');
}
{
  const chien = { mode_alimentaire: 'ration ménagère', age: '9 ans', traitements: 'aucun', maladies: [] };
  const texte = doseCMVForMenu(chien, 250);
  assert(texte.includes("Vit'i5 Bleu Senior"), 'senior → Bleu Senior dans le texte');
}
{
  const chien = { mode_alimentaire: 'ration mixte', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const texte = doseCMVForMenu(chien, 250);
  assert(texte.includes("Vit'i5 Rouge"), 'mixte → Rouge dans le texte');
}
{
  const malade = { mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: ['insuffisance rénale'] };
  const texte = doseCMVForMenu(malade, 250);
  assert(texte.includes('vétérinaire'), 'maladie → vétérinaire (pas de dose)');
  assert(!texte.includes('ml'), 'maladie → pas de ml dans le texte');
}

console.log('\n=== grammesViandePoisson ===\n');

{
  const igs = [
    { name: 'dinde hachée', qty_g_jour: 160, kcal_100g: 170 },
    { name: 'patate douce', qty_g_jour: 50, kcal_100g: 86 },
    { name: 'huile de colza', qty_g_jour: 10, kcal_100g: 900 },
    { name: 'CMV adulte', qty_g_jour: 0, kcal_100g: 0 },
  ];
  assert(grammesViandePoisson(igs) === 160, 'dinde seule → 160 g');
}
{
  const igs = [
    { name: 'bœuf haché', qty_g_jour: 100 },
    { name: 'saumon', qty_g_jour: 50 },
    { name: 'riz cuit', qty_g_jour: 80 },
  ];
  assert(grammesViandePoisson(igs) === 150, 'bœuf + saumon → 150 g');
}
{
  assert(grammesViandePoisson([]) === 0, 'liste vide → 0 g');
  assert(grammesViandePoisson(null) === 0, 'null → 0 g');
}

console.log('\n=== injecterDoseCMV ===\n');

{
  const chienObj = { id: 'abc', mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const menuData = {
    chiens: [{
      chien_id: 'abc',
      recette: {
        ingredients: [
          { name: 'dinde hachée', qty: '80 g' },
          { name: 'CMV adulte', qty: 'selon la notice de ton produit' },
        ],
      },
      ingredients_grammes_crus: [
        { name: 'dinde hachée', qty_g_jour: 250, kcal_100g: 170 },
        { name: 'CMV adulte', qty_g_jour: 0, kcal_100g: 0 },
      ],
    }],
  };
  injecterDoseCMV(menuData, { abc: chienObj });
  const cmvIng = menuData.chiens[0].recette.ingredients.find(i => i.name.toLowerCase().includes('cmv'));
  assert(cmvIng.qty.includes("Vit'i5 Orange"), 'injecterDoseCMV → Vit\'i5 Orange dans qty');
  assert(cmvIng.qty.includes('10 ml'), 'injecterDoseCMV → 10 ml (250 g dinde)');
  assert(!cmvIng.qty.includes('selon la notice de ton produit'), 'injecterDoseCMV remplace "selon la notice"');
}

console.log('\n=== injecterDoseCMV — batch_special (email) ===\n');

{
  const chienObj = { id: 'abc', mode_alimentaire: 'ration ménagère', age: '3 à 7 ans', traitements: 'aucun', maladies: [] };
  const menuData = {
    chiens: [{
      chien_id: 'abc',
      batch_special: 'CMV adulte + huile de saumon',
      recette: { ingredients: [{ name: 'CMV adulte', qty: 'selon la notice' }] },
      ingredients_grammes_crus: [
        { name: 'poulet', qty_g_jour: 250, kcal_100g: 110 },
      ],
    }],
  };
  injecterDoseCMV(menuData, { abc: chienObj });
  const bs = menuData.chiens[0].batch_special;
  assert(bs.includes("Vit'i5 Orange"), "batch_special → Vit'i5 Orange");
  assert(bs.includes('10 ml'), 'batch_special → 10 ml');
  assert(!bs.includes('CMV adulte'), 'batch_special → "CMV adulte" remplacé');
  assert(bs.includes('huile de saumon'), 'batch_special → huile de saumon conservée');
}

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
