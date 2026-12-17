// tests/preouverture.test.js
'use strict';

// Teste le guard pré-ouverture (api/_lib/preouverture.js) en mockant globalThis.fetch.
// Trois cas principaux : réponse 200 avec email, réponse 401, exception réseau.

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

const { isPreouverture, adminEmailFromReq } = require('../api/_lib/preouverture');

function makeReq(token) {
  return { headers: { authorization: token ? `Bearer ${token}` : undefined } };
}

console.log('\n=== Tests preouverture.js ===\n');

(async () => {
  const originalFetch = globalThis.fetch;

  // ── 1. MODE_PREOUVERTURE inactif ──────────────────────────
  console.log('1. MODE_PREOUVERTURE inactif');
  {
    delete process.env.MODE_PREOUVERTURE;
    assert(!(await isPreouverture(makeReq('tok'))), 'isPreouverture retourne false si MODE_PREOUVERTURE absent');
    assert(await adminEmailFromReq(makeReq('tok')) === null, 'adminEmailFromReq retourne null si MODE_PREOUVERTURE absent');
  }

  // ── 2. Token valide — email admin ─────────────────────────
  console.log('\n2. Token valide — email dans ADMIN_EMAILS');
  {
    process.env.MODE_PREOUVERTURE = '1';
    process.env.ADMIN_EMAILS = 'admin@example.com';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_KEY = 'service_key';
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ email: 'admin@example.com' }) });

    assert(!(await isPreouverture(makeReq('valid_token'))), 'admin reconnu → isPreouverture = false');
    assert(await adminEmailFromReq(makeReq('valid_token')) === 'admin@example.com', 'adminEmailFromReq retourne l\'email admin');
    globalThis.fetch = originalFetch;
  }

  // ── 3. Token valide — email non-admin ─────────────────────
  console.log('\n3. Token valide — email hors ADMIN_EMAILS');
  {
    process.env.MODE_PREOUVERTURE = '1';
    process.env.ADMIN_EMAILS = 'admin@example.com';
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ email: 'other@example.com' }) });

    assert(await isPreouverture(makeReq('valid_token')), 'non-admin → isPreouverture = true');
    assert(await adminEmailFromReq(makeReq('valid_token')) === null, 'adminEmailFromReq retourne null pour non-admin');
    globalThis.fetch = originalFetch;
  }

  // ── 4. Réponse 401 (token invalide côté Supabase) ─────────
  console.log('\n4. Réponse Supabase 401');
  {
    process.env.MODE_PREOUVERTURE = '1';
    globalThis.fetch = async () => ({ ok: false, status: 401 });

    assert(await isPreouverture(makeReq('bad_token')), 'token rejeté par Supabase → isPreouverture = true');
    assert(await adminEmailFromReq(makeReq('bad_token')) === null, 'adminEmailFromReq retourne null sur 401');
    globalThis.fetch = originalFetch;
  }

  // ── 5. Exception réseau ───────────────────────────────────
  console.log('\n5. Exception réseau');
  {
    process.env.MODE_PREOUVERTURE = '1';
    globalThis.fetch = async () => { throw new Error('Network error'); };

    assert(await isPreouverture(makeReq('tok')), 'exception réseau → isPreouverture = true (bloque par défaut)');
    assert(await adminEmailFromReq(makeReq('tok')) === null, 'adminEmailFromReq retourne null sur exception réseau');
    globalThis.fetch = originalFetch;
  }

  // ── 6. Pas de token ───────────────────────────────────────
  console.log('\n6. Pas de token Authorization');
  {
    process.env.MODE_PREOUVERTURE = '1';
    // fetch ne doit pas être appelé (court-circuit dans verifiedEmailFromSupabase)
    globalThis.fetch = async () => { throw new Error('fetch ne doit pas être appelé sans token'); };

    assert(await isPreouverture(makeReq(null)), 'sans token → isPreouverture = true');
    globalThis.fetch = originalFetch;
  }

  // Nettoyage
  delete process.env.MODE_PREOUVERTURE;
  delete process.env.ADMIN_EMAILS;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_KEY;

  console.log('\n' + '─'.repeat(40));
  console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
  if (failed > 0) process.exit(1);
})();
