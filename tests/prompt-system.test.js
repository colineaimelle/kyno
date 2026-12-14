'use strict';

// Vérifie que buildRapportPrompt retourne bien une chaîne (et non un boolean,
// null, ou objet) — ce qui causerait une erreur de validation côté Anthropic.

const { buildRapportPrompt, detecterSectionsVides } = require('../api/generate.js');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

const DATA_MINIMAL = {
  prenom: 'Viva',
  race: 'Labrador Retriever',
  poids: '28',
  age: '4 ans',
  sexe: 'femelle stérilisée',
  activite: 'modérée',
  email: 'test@test.fr',
  alimentation: ['croquettes'],
  tracas: [],
  intolerances: [],
  maladies: [],
  maladiesDiagnostiquees: [],
  comportement: [],
  objectif: [],
  coursesOu: [],
  modeAlimentaire: 'croquettes',
  budget: '50-100€/mois',
  equipement: [],
  tempsPrep: null,
  traitements: 'aucun',
  reactionsAllergiques: 'aucune',
  attentes: null,
  plan: 'waitlist',
};

const DATA_AVEC_EXTRAS = {
  ...DATA_MINIMAL,
  prenom: 'Neuf',
  race: 'Chihuahua',
  intolerances: ['poulet', 'boeuf'],
  maladiesDiagnostiquees: ['obésité'],
  traitements: 'anti-douleur',
  comportement: ['vorace'],
  objectif: ['perte de poids'],
};

console.log('\n=== buildRapportPrompt — format system ===\n');

// ── Cas minimal : pas d'intolérances ni de maladies ───────
{
  const r = buildRapportPrompt(DATA_MINIMAL, 'Hiver', '12.57', 614, []);
  assert(typeof r === 'string', 'retourne une string (cas minimal)');
  assert(r.length > 500, 'longueur > 500 caractères (cas minimal)');
  assert(!r.includes('undefined'), 'pas de "undefined" résiduel (cas minimal)');
  assert(r.startsWith('Tu es Kyno'), 'commence par "Tu es Kyno"');
}

// ── Cas avec extras : intolérances, maladies, traitements ─
{
  const r = buildRapportPrompt(DATA_AVEC_EXTRAS, 'Hiver', '3.17', 180, ['Chihuahua']);
  assert(typeof r === 'string', 'retourne une string (avec extras)');
  assert(r.length > 500, 'longueur > 500 caractères (avec extras)');
  assert(!r.includes('undefined'), 'pas de "undefined" résiduel (avec extras)');
  assert(r.includes('poulet'), 'intolérances présentes dans le prompt');
  assert(r.includes('obésité'), 'maladie présente dans le prompt');
}

// ── Pas de backtick non échappé qui ferait retourner un boolean ──
{
  const r = buildRapportPrompt(DATA_MINIMAL, 'Été', '12.57', 614, []);
  assert(r !== true && r !== false, 'pas un boolean (backtick non échappé détecté)');
}

// ── Compatible JSON.stringify pour le paramètre system ────
{
  const r = buildRapportPrompt(DATA_MINIMAL, 'Printemps', '12.57', 614, []);
  const json = JSON.stringify({ system: r, messages: [] });
  const parsed = JSON.parse(json);
  assert(typeof parsed.system === 'string', 'JSON.stringify/parse → system est une string');
  assert(parsed.system.length > 0, 'system non vide après sérialisation JSON');
}

// ── detecterSectionsVides exportée (smoke test) ───────────
{
  assert(typeof detecterSectionsVides === 'function', 'detecterSectionsVides exportée');
  assert(!detecterSectionsVides('## 1. Titre\n\nContenu.'), 'section remplie → false');
  assert(detecterSectionsVides('## 1. Titre\n\n## 2. Suite\n\nContenu.'), 'section vide → true');
}

// ── Croisé : race2 incluse dans le prompt ─────────────────
{
  const dataQ2Q2b = { ...DATA_MINIMAL, race: 'labrador', race2: 'labradore' };
  const r = buildRapportPrompt(dataQ2Q2b, 'Hiver', '12.57', 614, ['Labrador Retriever']);
  assert(r.includes('labrador × labradore (croisé)'), 'croisé (q2+q2b) : race2 incluse dans le prompt');
  assert(!r.includes('undefined'), 'pas de "undefined" avec race2');
}
{
  const dataCroise = { ...DATA_MINIMAL, race: 'croisé', race2: 'labradore' };
  const r = buildRapportPrompt(dataCroise, 'Hiver', '12.57', 614, []);
  assert(r.includes('croisé labradore'), '"croisé" en q2 + race2 : label correct');
  assert(!r.includes('undefined'), 'pas de "undefined" avec croisé + race2');
}

// ── Effort intense : toujours dans le prompt, sans lien fatigue/comportement ──
{
  const r = buildRapportPrompt(DATA_MINIMAL, 'Hiver', '12.57', 614, []);
  assert(r.includes('effort intense'), '"effort intense" présent dans le prompt');
  assert(!r.match(/effort.*fatig/i), '"effort intense" non lié à la fatigue');
  assert(!r.match(/effort.*comport/i), '"effort intense" non lié au comportement');
}

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
