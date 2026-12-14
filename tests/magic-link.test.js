'use strict';

// Tests statiques de api/magic-link.js
// Vérifie que chaque action est présente, que l'URL est dynamique,
// que le modèle n'est pas codé en dur, et que les comportements critiques sont intacts.

const fs   = require('fs');
const path = require('path');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

const src = fs.readFileSync(path.join(__dirname, '../api/magic-link.js'), 'utf8');

console.log('\n=== magic-link.js — actions et invariants ===\n');

// ── 1. Toutes les actions sont gérées ─────────────────────
console.log('-- Actions --');
assert(src.includes("action === 'consent'"),       "action 'consent' présente");
assert(src.includes("action === 'retractation'"),  "action 'retractation' présente");
assert(src.includes("action === 'resiliation'"),   "action 'resiliation' présente");
assert(src.includes("action === 'liste_attente'"), "action 'liste_attente' présente");
assert(src.includes('/auth/v1/otp'),               "envoi du lien magique Supabase présent");

// ── 2. URL dynamique — jamais de prod en dur dans le redirect ─
console.log('\n-- URL dynamique --');
assert(src.includes('reqBaseUrl'),                 'reqBaseUrl définie dans le fichier');
assert(src.includes('reqBaseUrl(req)'),            'reqBaseUrl(req) utilisée pour le redirect');
assert(!src.includes("'https://project-jlc6z.vercel.app'"), 'pas d\'URL project-jlc6z en dur');

// ── 3. Repli SITE_URL — jamais un chemin relatif ──────────
console.log('\n-- Repli SITE_URL --');
assert(src.includes("'https://monkyno.fr'"),       "repli final vers 'https://monkyno.fr' (URL absolue)");
assert(src.includes('VERCEL_BRANCH_URL'),          'chaîne de repli VERCEL_BRANCH_URL présente');
assert(src.includes('VERCEL_URL'),                 'chaîne de repli VERCEL_URL présente');

// ── 4. Modèle — aucun identifiant codé en dur ─────────────
console.log('\n-- Modèle Claude --');
assert(!src.includes('claude-sonnet-4-5'),         "pas de 'claude-sonnet-4-5' (retiré le 30 nov 2026)");
assert(!src.includes("'claude-sonnet-4-6'"),       "pas de 'claude-sonnet-4-6' en dur (passe par genererMenuFoyer → MODELE_CLAUDE)");
assert(!src.includes("'claude-sonnet-"),           "aucun identifiant claude-sonnet en dur");

// ── 5. Pipeline menu multi-chien ──────────────────────────
console.log('\n-- Pipeline menu --');
assert(src.includes('genererMenuFoyer'),           'genererMenuFoyer importé et utilisé');
assert(src.includes('enregistrerMenuChien'),       'enregistrerMenuChien importé et utilisé');
assert(src.includes('sendEmailMenu'),              'sendEmailMenu appelé après génération');

// ── 6. Conformité consentement ───────────────────────────
console.log('\n-- Conformité --');
assert(src.includes('cgv_version'),               'cgv_version enregistrée');
assert(src.includes('case_retractation'),         'case_retractation enregistrée');
assert(src.includes('case_newsletter'),           'case_newsletter enregistrée');
assert(src.includes('consent_logs'),              'table consent_logs ciblée');

// ── 7. Rétractation et résiliation — deux emails chacune ─
console.log('\n-- Emails rétractation / résiliation --');
{
  const retractBlock = src.slice(src.indexOf("action === 'retractation'"), src.indexOf("action === 'resiliation'"));
  const countSendBrevo = (retractBlock.match(/sendBrevoEmail/g) || []).length;
  assert(countSendBrevo >= 2, 'rétractation envoie au moins 2 emails (admin + client)');
}
{
  const resilBlock = src.slice(src.indexOf("action === 'resiliation'"), src.indexOf("action === 'liste_attente'"));
  const countSendBrevo = (resilBlock.match(/sendBrevoEmail/g) || []).length;
  assert(countSendBrevo >= 2, 'résiliation envoie au moins 2 emails (admin + client)');
}

// ── 8. Liste d'attente — Brevo + consent_logs ────────────
console.log('\n-- Liste d\'attente --');
{
  const start = src.indexOf("action === 'liste_attente'");
  // On prend jusqu'au commentaire qui marque la fin du bloc liste_attente
  const end   = src.indexOf('// ── 1. Envoyer le lien magique', start);
  const listBlock = src.slice(start, end);
  assert(listBlock.includes('brevo.com/v3/contacts'), 'liste_attente ajoute à Brevo');
  assert(listBlock.includes('consent_logs'),          'liste_attente enregistre dans consent_logs');
}

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
