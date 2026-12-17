// tests/sanitize-rapport.test.js
'use strict';

const { sanitizeRapportHtml, stripEmojis } = require('../api/_lib/sanitize-rapport');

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

console.log('\n=== Tests sanitize-rapport.js ===\n');

// 1. Balises autorisées conservées
console.log('1. Balises autorisées');
{
  const input = '<h2>Titre</h2><p style="margin:0 0 18px;"><strong style="color:#451A36;">Gras</strong> et <em>italique</em></p><ul><li>item</li></ul><br>';
  const out = sanitizeRapportHtml(input);
  assert(out.includes('<h2>'), 'h2 conservé');
  assert(out.includes('<p '), 'p avec style conservé');
  assert(out.includes('<strong '), 'strong avec style conservé');
  assert(out.includes('<em>'), 'em conservé');
  assert(out.includes('<ul>'), 'ul conservé');
  assert(out.includes('<li>'), 'li conservé');
  assert(out.includes('<br>'), 'br conservé');
}

// 2. <script> supprimé avec son contenu
console.log('\n2. Suppression <script>');
{
  const input = '<p>Bonjour</p><script>alert("xss")</script><p>Suite</p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('<script'), '<script> tag supprimé');
  assert(!out.includes('alert'), 'contenu du script supprimé');
  assert(out.includes('<p>Bonjour</p>'), 'contenu légitime conservé');
  assert(out.includes('<p>Suite</p>'), 'texte après script conservé');
}

// 3. <img onerror> supprimé
console.log('\n3. Suppression <img onerror>');
{
  const input = '<p>Texte</p><img src="x" onerror="alert(1)"><p>Fin</p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('<img'), '<img> tag supprimé (balise non autorisée)');
  assert(!out.includes('onerror'), 'attribut onerror supprimé');
  assert(out.includes('<p>Texte</p>'), 'texte autour conservé');
}

// 4. Attributs on* sur balise autorisée supprimés
console.log('\n4. Suppression attributs on*');
{
  const input = '<p onclick="alert(1)" style="margin:0;">Clic</p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('onclick'), 'onclick supprimé');
  assert(out.includes('style="margin:0;"'), 'style conservé');
  assert(out.includes('Clic'), 'texte conservé');
}

// 5. href javascript: supprimé
console.log('\n5. Suppression javascript: href');
{
  const input = '<p>Lien : <a href="javascript:alert(1)">clique</a></p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('<a'), '<a> tag supprimé (balise non autorisée)');
  assert(!out.includes('javascript:'), 'javascript: supprimé');
  assert(out.includes('clique'), 'texte du lien conservé');
}

// 6. <style> supprimé avec son contenu
console.log('\n6. Suppression <style>');
{
  const input = '<style>body{display:none}</style><p>Visible</p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('<style'), '<style> supprimé');
  assert(!out.includes('display:none'), 'contenu du style supprimé');
  assert(out.includes('<p>Visible</p>'), 'texte légitime conservé');
}

// 7. <iframe> supprimé
console.log('\n7. Suppression <iframe>');
{
  const input = '<p>Avant</p><iframe src="https://evil.com"></iframe><p>Après</p>';
  const out = sanitizeRapportHtml(input);
  assert(!out.includes('<iframe'), '<iframe> supprimé');
  assert(out.includes('<p>Avant</p>'), 'texte avant conservé');
  assert(out.includes('<p>Après</p>'), 'texte après conservé');
}

// 8. Null / vide
console.log('\n8. Cas limites');
{
  assert(sanitizeRapportHtml(null) === '', 'null → chaîne vide');
  assert(sanitizeRapportHtml('') === '', 'chaîne vide → chaîne vide');
  assert(sanitizeRapportHtml('<p>OK</p>') === '<p>OK</p>', 'HTML propre inchangé');
}

// 9. filtrerVocabInterdit — vocabulaire médical interdit
console.log('\n9. filtrerVocabInterdit');
{
  const { filtrerVocabInterdit } = require('../api/_lib/sanitize-rapport');

  // Mots interdits → phrase retirée
  assert(!filtrerVocabInterdit('Une approche de naturopathie canine.').includes('naturopathie'),
    'naturopathie retiré');
  assert(!filtrerVocabInterdit('Cette alimentation peut guérir son arthrose.').includes('guérir'),
    'guérir retiré');
  assert(!filtrerVocabInterdit('Ce régime peut soigner la dermatose.').includes('soigner'),
    'soigner retiré');
  assert(!filtrerVocabInterdit('Les oméga-3 soulagent les douleurs articulaires.').includes('soulager'),
    'soulager retiré');
  assert(!filtrerVocabInterdit('Idéal pour un chien hypoallergénique.').includes('hypoallergénique'),
    'hypoallergénique retiré');
  assert(!filtrerVocabInterdit('Un anti-inflammatoire naturel efficace.').includes('anti-inflammatoire'),
    'anti-inflammatoire retiré');
  assert(!filtrerVocabInterdit('Ce régime rénal est adapté.').includes('régime rénal'),
    'régime rénal retiré');
  assert(!filtrerVocabInterdit('Cette ration est parfaitement équilibrée.').includes('équilibrée'),
    'parfaitement équilibré retiré');
  assert(!filtrerVocabInterdit("L'alimentation peut prévenir la maladie rénale.").includes('prévenir la maladie'),
    'prévenir la maladie retiré');

  // Négations conservées (aucun / aucune)
  assert(filtrerVocabInterdit('Ne jamais prétendre guérir une maladie.').includes('guérir'),
    'guérir conservé dans une négation');
  assert(filtrerVocabInterdit("Cette ration n'a aucune capacité à guérir.").includes('guérir'),
    'guérir conservé avec "aucune" (féminin)');

  // Remplacement "complément alimentaire" → "aliment complémentaire"
  const r1 = filtrerVocabInterdit('Ajouter un complément alimentaire adapté.');
  assert(r1.includes('aliment complémentaire') && !r1.includes('complément alimentaire'),
    'complément alimentaire → aliment complémentaire');
  const r2 = filtrerVocabInterdit('Les compléments alimentaires sont utiles.');
  assert(r2.includes('aliments complémentaires') && !r2.includes('compléments alimentaires'),
    'compléments alimentaires → aliments complémentaires');

  // Texte sans mot interdit → inchangé
  const propre = 'Cette alimentation soutient sa vitalité.';
  assert(filtrerVocabInterdit(propre) === propre, 'texte propre inchangé');

  // Null / vide
  assert(filtrerVocabInterdit(null) === null, 'null → null');
  assert(filtrerVocabInterdit('') === '', 'chaîne vide → chaîne vide');
}

// 10. Suppression emojis — stripEmojis
console.log('\n10. Suppression emojis (stripEmojis)');
{
  assert(stripEmojis('Bonjour 🐶') === 'Bonjour ', 'emoji chien supprimé');
  assert(stripEmojis('✅ Point clé') === ' Point clé', 'emoji case cochée supprimé');
  assert(stripEmojis('🌿 Oméga-3') === ' Oméga-3', 'emoji feuille supprimé');
  assert(stripEmojis('Texte sans emoji') === 'Texte sans emoji', 'texte sans emoji inchangé');
  assert(stripEmojis('') === '', 'chaîne vide inchangée');
  assert(stripEmojis(null) === '', 'null → chaîne vide');
  assert(stripEmojis('👨‍👩‍👧 famille') === ' famille', 'séquence ZWJ supprimée');
  assert(!stripEmojis('🐕 Énergie : 800 kcal/jour').includes('🐕'), 'emoji au début d\'une carte En bref supprimé');
}

console.log('\n' + '─'.repeat(40));
console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
if (failed > 0) process.exit(1);
