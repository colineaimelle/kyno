// tests/chat-patch.test.js
// Usage : node tests/chat-patch.test.js

'use strict';

const { buildChienPatch, CHIEN_COLS_AUTORISE } = require('../api/_lib/chatPatch');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓  ${message}`);
    passed++;
  } else {
    console.error(`  ✗  ${message}`);
    failed++;
  }
}

console.log('\n=== Tests chat-patch.js ===\n');

// ── 1. Champs chien vs champs inconnus ───────────────────────────────────────
console.log('1. Routage des champs');
{
  const { chienPatch, ignoredFields } = buildChienPatch(
    { activite: 'sportif', maladies: 'otite', reaction_statut: 'ok' },
    {},
    '2026-11-30'
  );
  assert(chienPatch.activite === 'sportif', 'activite → chienPatch');
  assert(!('maladies' in chienPatch), 'maladies non whitelist → ignoré');
  assert(!('reaction_statut' in chienPatch), 'reaction_statut non whitelist → ignoré');
  assert(ignoredFields.includes('maladies'), 'maladies dans ignoredFields');
  assert(ignoredFields.includes('reaction_statut'), 'reaction_statut dans ignoredFields');
}
{
  const { chienPatch } = buildChienPatch(
    { antecedents: 'fracture 2023', score_sante: 85, digestion: 'selles normales' },
    {},
    '2026-11-30'
  );
  assert(chienPatch.antecedents === 'fracture 2023', 'antecedents → chienPatch');
  assert(chienPatch.score_sante === 85, 'score_sante → chienPatch');
  assert(chienPatch.digestion === 'selles normales', 'digestion → chienPatch');
}

// ── 2. Champ inconnu seul n'empêche pas les autres ───────────────────────────
console.log('\n2. Champ inconnu isolé');
{
  const { chienPatch, ignoredFields } = buildChienPatch(
    { poids: 12.5, traitements: 'antiflea', mode_alimentaire: 'barf' },
    {},
    '2026-11-30'
  );
  assert(chienPatch.poids === 12.5, 'poids envoyé malgré champs inconnus');
  assert(!('traitements' in chienPatch), 'traitements ignoré');
  assert(!('mode_alimentaire' in chienPatch), 'mode_alimentaire ignoré');
  assert(ignoredFields.length === 2, '2 champs ignorés');
}

// ── 3. poids_historique — dédoublonnage par jour, sans troncature ────────────
console.log('\n3. poids_historique');
{
  const existing = [
    { label: '2026-11-01', poids: 10 },
    { label: '2026-11-15', poids: 10.2 },
    { label: '2026-11-30', poids: 10.4 }, // même jour → doit être remplacé
  ];
  const { chienPatch } = buildChienPatch(
    { poids: 10.6 },
    { poids_historique: existing },
    '2026-11-30'
  );
  const hist = chienPatch.poids_historique;
  assert(Array.isArray(hist), 'poids_historique est un tableau');
  assert(hist.length === 3, 'dédoublonnage : 3 entrées (pas 4)');
  assert(hist[hist.length - 1].poids === 10.6, 'dernière entrée = nouveau poids');
  assert(hist.filter(e => e.label === '2026-11-30').length === 1, 'une seule entrée pour ce jour');
}
{
  // Vérifier l'absence de troncature sur 7+ entrées
  const longHist = Array.from({ length: 10 }, (_, i) => ({ label: `2026-0${Math.floor(i/9)+1}-${String(i+1).padStart(2,'0')}`, poids: 10 + i * 0.1 }));
  const { chienPatch } = buildChienPatch(
    { poids: 11 },
    { poids_historique: longHist },
    '2026-12-01'
  );
  assert(chienPatch.poids_historique.length === 11, 'pas de troncature (11 entrées)');
}

// ── 4. digestion_historique — alimenté quand digestion mise à jour ───────────
console.log('\n4. digestion_historique');
{
  const { chienPatch } = buildChienPatch(
    { digestion: 'selles molles' },
    { digestion_historique: [] },
    '2026-11-30'
  );
  assert(chienPatch.digestion === 'selles molles', 'digestion enregistrée');
  assert(Array.isArray(chienPatch.digestion_historique), 'digestion_historique est un tableau');
  assert(chienPatch.digestion_historique.length === 1, 'une entrée ajoutée');
  assert(chienPatch.digestion_historique[0].date === '2026-11-30', 'date correcte');
  assert(chienPatch.digestion_historique[0].etat === 'selles molles', 'etat correct');
}
{
  const existing = [
    { date: '2026-11-29', etat: 'normales' },
    { date: '2026-11-30', etat: 'molles' }, // même jour → remplacé
  ];
  const { chienPatch } = buildChienPatch(
    { digestion: 'normales' },
    { digestion_historique: existing },
    '2026-11-30'
  );
  assert(chienPatch.digestion_historique.length === 2, 'dédoublonnage du même jour');
  assert(chienPatch.digestion_historique.find(e => e.date === '2026-11-30').etat === 'normales', 'nouvelle valeur pour ce jour');
}

// ── 5. objectifs array → JSON string ─────────────────────────────────────────
console.log('\n5. objectifs (text en base)');
{
  const { chienPatch } = buildChienPatch(
    { objectifs: ['santé générale', 'perte de poids'] },
    {},
    '2026-11-30'
  );
  assert(typeof chienPatch.objectifs === 'string', 'objectifs sérialisé en string');
  const parsed = JSON.parse(chienPatch.objectifs);
  assert(Array.isArray(parsed) && parsed[0] === 'santé générale', 'contenu préservé après parse');
}
{
  const { chienPatch } = buildChienPatch(
    { objectifs: 'santé générale' },
    {},
    '2026-11-30'
  );
  assert(typeof chienPatch.objectifs === 'string', 'objectifs string déjà string → inchangé');
}

// ── 6. allergies fusionnées ───────────────────────────────────────────────────
console.log('\n6. allergies');
{
  const { chienPatch } = buildChienPatch(
    { allergies: ['porc'] },
    { allergies: ['poulet', 'oeuf'] },
    '2026-11-30'
  );
  assert(chienPatch.allergies.includes('poulet'), 'allergies existantes conservées');
  assert(chienPatch.allergies.includes('porc'), 'nouvelle allergie ajoutée');
  assert(chienPatch.allergies.length === 3, 'pas de doublon');
}

// ── 7. CHIEN_COLS_AUTORISE contient les colonnes attendues ────────────────────
console.log('\n7. Whitelist');
['poids', 'poids_historique', 'allergies', 'sensibilites', 'objectifs',
 'activite', 'comportement', 'antecedents', 'score_sante', 'digestion', 'digestion_historique'
].forEach(col => {
  assert(CHIEN_COLS_AUTORISE.has(col), `${col} dans la whitelist`);
});
['race', 'age', 'sexe', 'maladies', 'traitements', 'observations'].forEach(col => {
  assert(!CHIEN_COLS_AUTORISE.has(col), `${col} hors whitelist`);
});

// ── Résultat ─────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(40)}`);
console.log(`OK : ${passed}  |  ÉCHEC : ${failed}  |  Total : ${passed + failed}`);
if (failed > 0) process.exit(1);
