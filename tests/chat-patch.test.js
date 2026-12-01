// tests/chat-patch.test.js
// Usage : node tests/chat-patch.test.js

'use strict';

const { buildChienPatch, CHIEN_COLS_AUTORISE, normaliserDigestion } = require('../api/_lib/chatPatch');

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
    { activite: 'sportif', champ_invente: 'valeur', colonne_inconnue: 42 },
    {},
    '2026-11-30'
  );
  assert(chienPatch.activite === 'sportif', 'activite → chienPatch');
  assert(!('champ_invente' in chienPatch), 'champ_invente non whitelist → ignoré');
  assert(!('colonne_inconnue' in chienPatch), 'colonne_inconnue non whitelist → ignoré');
  assert(ignoredFields.includes('champ_invente'), 'champ_invente dans ignoredFields');
  assert(ignoredFields.includes('colonne_inconnue'), 'colonne_inconnue dans ignoredFields');
}
{
  const { chienPatch } = buildChienPatch(
    { antecedents: 'fracture 2023', score_sante: 85, digestion: 'selles normales' },
    {},
    '2026-11-30'
  );
  assert(chienPatch.antecedents === 'fracture 2023', 'antecedents → chienPatch');
  assert(chienPatch.score_sante === 85, 'score_sante → chienPatch');
  assert(chienPatch.digestion === 'Selles normales', 'digestion → chienPatch (normalisé)');
}

// ── 2. Champ inconnu seul n'empêche pas les autres ───────────────────────────
console.log('\n2. Champ inconnu isolé');
{
  const { chienPatch, ignoredFields } = buildChienPatch(
    { poids: 12.5, champ_foo: 'x', champ_bar: 99 },
    {},
    '2026-11-30'
  );
  assert(chienPatch.poids === 12.5, 'poids envoyé malgré champs inconnus');
  assert(!('champ_foo' in chienPatch), 'champ_foo ignoré');
  assert(!('champ_bar' in chienPatch), 'champ_bar ignoré');
  assert(ignoredFields.length === 2, '2 champs ignorés');
}

// ── 3. poids_historique — backfill, dédoublonnage, sans troncature ───────────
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
{
  // Backfill : historique vide → ajouter l'ancien poids daté du created_at
  const { chienPatch } = buildChienPatch(
    { poids: 2.2 },
    { poids: 2.0, poids_historique: [], created_at: '2026-10-01T10:00:00Z' },
    '2026-12-01'
  );
  assert(chienPatch.poids_historique.length === 2, 'backfill : 2 entrées (ancien + nouveau)');
  assert(chienPatch.poids_historique[0].poids === 2.0, 'ancien poids en premier');
  assert(chienPatch.poids_historique[1].poids === 2.2, 'nouveau poids en dernier');
  assert(chienPatch.poids_historique[0].label !== '2026-12-01', 'ancien poids daté du created_at');
}
{
  // Backfill ignoré si created_at est aujourd'hui
  const { chienPatch } = buildChienPatch(
    { poids: 2.2 },
    { poids: 2.0, poids_historique: [], created_at: '2026-12-01T08:00:00Z' },
    '2026-12-01'
  );
  assert(chienPatch.poids_historique.length === 1, 'pas de backfill si created_at = aujourd\'hui');
}
{
  // Pas de backfill si l'historique existant n'est pas vide
  const { chienPatch } = buildChienPatch(
    { poids: 2.4 },
    { poids: 2.2, poids_historique: [{ label: '2026-11-01', poids: 2.0 }, { label: '2026-11-30', poids: 2.2 }], created_at: '2026-10-01T10:00:00Z' },
    '2026-12-01'
  );
  assert(chienPatch.poids_historique.length === 3, 'pas de backfill si historique non vide');
}

// ── 4. digestion_historique — alimenté quand digestion mise à jour ───────────
console.log('\n4. digestion_historique');
{
  const { chienPatch } = buildChienPatch(
    { digestion: 'selles molles' },
    { digestion_historique: [] },
    '2026-11-30'
  );
  assert(chienPatch.digestion === 'Selles molles', 'digestion normalisée en "Selles molles"');
  assert(Array.isArray(chienPatch.digestion_historique), 'digestion_historique est un tableau');
  assert(chienPatch.digestion_historique.length === 1, 'une entrée ajoutée');
  assert(chienPatch.digestion_historique[0].date === '2026-11-30', 'date correcte');
  assert(chienPatch.digestion_historique[0].etat === 'Selles molles', 'etat normalisé dans historique');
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
  assert(chienPatch.digestion_historique.find(e => e.date === '2026-11-30').etat === 'Selles normales', 'nouvelle valeur normalisée pour ce jour');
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

// ── 7. Whitelist — toutes les colonnes writable confirmées ───────────────────
console.log('\n7. Whitelist');
[
  'poids', 'poids_historique', 'poids_ideal',
  'allergies', 'sensibilites', 'reactions_allergiques',
  'objectifs', 'activite', 'comportement', 'antecedents', 'score_sante',
  'digestion', 'digestion_historique',
  'maladies', 'traitements', 'reaction_statut', 'mode_alimentaire', 'alimentation_actuelle',
  'observations', 'proteine_principale', 'apports', 'batch_special',
  'ingredients_grammes_crus', 'recette', 'recette_verifiee', 'score_bullets',
  'derniere_generation', 'chat_history', 'msg_count', 'msg_count_date',
  'cible_kcal_jour', 'kcal_jour_recette', 'poids_reference_kg', 'apports_calcules_le',
].forEach(col => {
  assert(CHIEN_COLS_AUTORISE.has(col), `${col} dans la whitelist`);
});
['race', 'age', 'sexe', 'id', 'user_email', 'actif', 'ordre', 'prenom_chien', 'created_at'].forEach(col => {
  assert(!CHIEN_COLS_AUTORISE.has(col), `${col} hors whitelist (verrouillé)`);
});

// ── 8. reactions_allergiques (text) → toujours une chaîne ────────────────────
console.log('\n8. reactions_allergiques (text)');
{
  const { chienPatch } = buildChienPatch(
    { reactions_allergiques: 'rougeurs et vomissements après porc' },
    {},
    '2026-12-01'
  );
  assert(typeof chienPatch.reactions_allergiques === 'string', 'string → reste string');
}
{
  const { chienPatch } = buildChienPatch(
    { reactions_allergiques: ['rougeurs', 'vomissements'] },
    {},
    '2026-12-01'
  );
  assert(typeof chienPatch.reactions_allergiques === 'string', 'array → sérialisé en string');
  const parsed = JSON.parse(chienPatch.reactions_allergiques);
  assert(Array.isArray(parsed) && parsed[0] === 'rougeurs', 'contenu préservé après parse');
}

// ── 9. Les 5 colonnes précédemment exclues passent dans chienPatch ───────────
console.log('\n9. Colonnes jsonb/text précédemment manquantes');
{
  const { chienPatch, ignoredFields } = buildChienPatch(
    {
      maladies: ['diabète', 'hypothyroïdie'],
      traitements: 'Levothyrox 0.1 mg/j',
      reaction_statut: 'stable',
      mode_alimentaire: 'barf',
      alimentation_actuelle: { marque: 'Acana', type: 'croquettes' },
    },
    {},
    '2026-12-01'
  );
  assert(Array.isArray(chienPatch.maladies), 'maladies (jsonb) → chienPatch');
  assert(chienPatch.traitements === 'Levothyrox 0.1 mg/j', 'traitements (text) → chienPatch');
  assert(chienPatch.reaction_statut === 'stable', 'reaction_statut (text) → chienPatch');
  assert(chienPatch.mode_alimentaire === 'barf', 'mode_alimentaire (text) → chienPatch');
  assert(typeof chienPatch.alimentation_actuelle === 'object', 'alimentation_actuelle (jsonb) → chienPatch');
  assert(ignoredFields.length === 0, 'aucun champ ignoré pour ces 5 colonnes');
}

// ── 10. Normalisation digestion ───────────────────────────────────────────────
console.log('\n10. normaliserDigestion');
{
  assert(normaliserDigestion('Selles normales') === 'Selles normales', 'valeur canonique → inchangée');
  assert(normaliserDigestion('selles normales') === 'Selles normales', 'lowercase → capitalisé');
  assert(normaliserDigestion('Selles molles') === 'Selles molles', 'Selles molles exact');
  assert(normaliserDigestion('Diarrhée') === 'Diarrhée', 'Diarrhée exact');
  assert(normaliserDigestion('Constipation') === 'Constipation', 'Constipation exact');
  assert(normaliserDigestion('Transit irrégulier') === 'Transit irrégulier', 'Transit irrégulier exact');
  assert(normaliserDigestion('diarrhée depuis hier') === 'Diarrhée', 'temporalité → Diarrhée');
  assert(normaliserDigestion('constipé depuis 2 jours') === 'Constipation', 'constipé → Constipation');
  assert(normaliserDigestion('des selles plutôt molles') === 'Selles molles', 'molle → Selles molles');
  assert(normaliserDigestion('normale, rien à signaler') === 'Selles normales', 'normale → Selles normales');
  assert(normaliserDigestion('selles molles puis constipation depuis hier, transit perturbé') === 'Constipation', 'phrase longue multi-états → premier match prioritaire');
  assert(normaliserDigestion('transit un peu perturbé') === 'Transit irrégulier', 'perturbé sans mot-clé précis → Transit irrégulier');
  assert(normaliserDigestion(null) === null, 'null → null');
}

// ── Résultat ─────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(40)}`);
console.log(`OK : ${passed}  |  ÉCHEC : ${failed}  |  Total : ${passed + failed}`);
if (failed > 0) process.exit(1);
