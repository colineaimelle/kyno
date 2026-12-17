// tests/cron-preouverture.test.js
'use strict';

// Vérifie que les routes cron passent avec CRON_SECRET même quand MODE_PREOUVERTURE=1.
// Ces handlers n'importent pas isPreouverture ; ce test le confirme en practice.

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

function makeRes() {
  const res = { _status: 200, _json: null };
  res.status = (s) => { res._status = s; return res; };
  res.json = (j) => { res._json = j; return res; };
  res.end = () => res;
  return res;
}

function makeReq(secret, method = 'GET') {
  return {
    headers: { authorization: secret ? `Bearer ${secret}` : '' },
    method,
    body: {},
  };
}

const SECRET = 'test-cron-secret';

process.env.CRON_SECRET       = SECRET;
process.env.SUPABASE_URL      = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'service_key';
process.env.MODE_PREOUVERTURE = '1';

console.log('\n=== Tests cron × pré-ouverture ===\n');

(async () => {
  const originalFetch = globalThis.fetch;

  // ── ping-db (keep-alive) ──────────────────────────────────────
  console.log('1. ping-db — accessible avec CRON_SECRET même en mode pré-ouverture');
  {
    const handler = require('../api/ping-db');

    globalThis.fetch = async () => ({ ok: true });
    const res = makeRes();
    await handler(makeReq(SECRET), res);
    assert(res._status === 200, 'ping-db → 200 avec CRON_SECRET + MODE_PREOUVERTURE=1');
    assert(res._json?.success === true, 'ping-db → success:true');

    globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => 'err' });
    const res2 = makeRes();
    await handler(makeReq('mauvais'), res2);
    assert(res2._status === 401, 'ping-db → 401 sans CRON_SECRET valide');

    globalThis.fetch = originalFetch;
  }

  // ── cron-rapport-orphelins ────────────────────────────────────
  console.log('\n2. cron-rapport-orphelins — accessible avec CRON_SECRET même en mode pré-ouverture');
  {
    const handler = require('../api/cron-rapport-orphelins');

    let callCount = 0;
    globalThis.fetch = async (url) => {
      callCount++;
      if (url.includes('rate_limit_logs')) return { ok: true };
      // chien SELECT → aucun orphelin
      return { ok: true, json: async () => [] };
    };

    const res = makeRes();
    await handler(makeReq(SECRET), res);
    assert(res._status === 200, 'cron-rapport-orphelins → 200 avec CRON_SECRET + MODE_PREOUVERTURE=1');
    assert(res._json?.orphelins === 0, 'cron-rapport-orphelins → orphelins:0');

    globalThis.fetch = originalFetch;
    const res2 = makeRes();
    await handler(makeReq('mauvais'), res2);
    assert(res2._status === 401, 'cron-rapport-orphelins → 401 sans CRON_SECRET valide');
  }

  // ── cron-menu ─────────────────────────────────────────────────
  console.log('\n3. cron-menu — accessible avec CRON_SECRET même en mode pré-ouverture');
  {
    const handler = require('../api/cron-menu');

    // Premier fetch = SELECT user → liste vide → retour immédiat
    globalThis.fetch = async () => ({ ok: true, json: async () => [] });

    const res = makeRes();
    await handler(makeReq(SECRET), res);
    assert(res._status === 200, 'cron-menu → 200 avec CRON_SECRET + MODE_PREOUVERTURE=1');
    assert(res._json?.processed === 0, 'cron-menu → processed:0 (aucun abonné)');

    globalThis.fetch = originalFetch;
    const res2 = makeRes();
    await handler(makeReq('mauvais'), res2);
    assert(res2._status === 401, 'cron-menu → 401 sans CRON_SECRET valide');
  }

  // ── Nettoyage ────────────────────────────────────────────────
  delete process.env.CRON_SECRET;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_KEY;
  delete process.env.MODE_PREOUVERTURE;

  console.log('\n' + '─'.repeat(40));
  console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
  if (failed > 0) process.exit(1);
})();
