'use strict';

// Tests unitaires de la logique reqBaseUrl (dérivation URL depuis req.headers)
// Couvre le correctif preview → production dans api/connexion.js et magic-link.js.

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

// Copie de la fonction testée (identique dans connexion.js et magic-link.js)
function reqBaseUrl(req, fallback) {
  const proto = ((req && req.headers && req.headers['x-forwarded-proto']) || 'https').split(',')[0].trim();
  const host  = (req && req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '';
  return host ? `${proto}://${host}` : (fallback || 'https://monkyno.fr');
}

console.log('\n=== reqBaseUrl — preview vs production ===\n');

// ── Cas preview (x-forwarded-host présent) ────────────────────────────────────
assert(
  reqBaseUrl({ headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'kyno-git-charte-kyno-coline.vercel.app' } })
    === 'https://kyno-git-charte-kyno-coline.vercel.app',
  'preview → x-forwarded-host utilisé'
);

// ── Production via SITE_URL configuré ────────────────────────────────────────
assert(
  reqBaseUrl({ headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'monkyno.fr' } }, 'https://monkyno.fr')
    === 'https://monkyno.fr',
  'production → host correct'
);

// ── x-forwarded-proto avec plusieurs valeurs (proxy chain) ───────────────────
assert(
  reqBaseUrl({ headers: { 'x-forwarded-proto': 'https,http', 'x-forwarded-host': 'preview.vercel.app' } })
    === 'https://preview.vercel.app',
  'premier proto seulement (proxy chain)'
);

// ── Fallback sur req.headers.host si x-forwarded-host absent ─────────────────
assert(
  reqBaseUrl({ headers: { host: 'monkyno.fr' } }, 'https://fallback.fr')
    === 'https://monkyno.fr',
  'fallback sur req.headers.host'
);

// ── Fallback statique si aucun host ──────────────────────────────────────────
assert(
  reqBaseUrl({ headers: {} }, 'https://monkyno.fr')
    === 'https://monkyno.fr',
  'fallback statique si headers vides'
);

// ── Comportement sûr si req null/undefined ────────────────────────────────────
assert(
  typeof reqBaseUrl(null, 'https://monkyno.fr') === 'string',
  'pas de crash si req = null'
);
assert(
  typeof reqBaseUrl(undefined, 'https://monkyno.fr') === 'string',
  'pas de crash si req = undefined'
);

// ── Vérification que le redirect_to est bien construit ───────────────────────
{
  const basePreview = reqBaseUrl({ headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'preview.vercel.app' } });
  const redirectTo = `${basePreview}/espace-client.html`;
  assert(redirectTo === 'https://preview.vercel.app/espace-client.html', 'redirect_to pointe vers preview');
}
{
  const baseProd = reqBaseUrl({ headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'monkyno.fr' } });
  const connexionUrl = `${baseProd}/connexion.html?t=abc123`;
  assert(connexionUrl === 'https://monkyno.fr/connexion.html?t=abc123', 'connexionUrl pointe vers prod');
}

// ── generate.js — URL dynamique dans la chaîne email rapport ─────────────────
{
  const fs   = require('fs');
  const path = require('path');
  const src  = fs.readFileSync(path.join(__dirname, '../api/generate.js'), 'utf8');

  console.log('\n=== generate.js — chaîne email rapport (waitUntil → connexion.html) ===\n');

  assert(!src.includes('https://project-jlc6z.vercel.app'),
    'generate.js : pas d\'URL project-jlc6z codée en dur');
  assert(src.includes('const baseUrl = reqBaseUrl(req)'),
    'generate.js : baseUrl = reqBaseUrl(req) dans le handler');
  assert(src.includes('generateRapportAndSend(data, ordre, baseUrl)'),
    'generate.js : baseUrl transmis à generateRapportAndSend (waitUntil)');
  assert(src.includes('${siteBase}/connexion.html'),
    'generate.js : lien connexion.html construit depuis siteBase (pas SITE_URL brut)');
}

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
