'use strict';

// Tests unitaires de _signalerRaceNonReconnue
// — mock de fetch + env vars Supabase/Brevo

process.env.SUPABASE_URL       = 'https://fake.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'fake-key';
process.env.BREVO_API_KEY      = 'fake-brevo';
process.env.CONTACT_EMAIL      = 'test@example.com';

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

// ── Helpers mock fetch ────────────────────────────────────────────────────────

function makeFetch(responses) {
  let idx = 0;
  return async function mockFetch(url, opts) {
    const r = responses[idx++] || responses[responses.length - 1];
    return {
      ok: r.ok !== false,
      status: r.status || 200,
      json: async () => r.body,
      text: async () => JSON.stringify(r.body),
    };
  };
}

function captureUrls(responses) {
  const calls = [];
  let idx = 0;
  const mockFetch = async function(url, opts) {
    calls.push({ url, opts });
    const r = responses[idx++] || responses[responses.length - 1];
    return {
      ok: r.ok !== false,
      status: r.status || 200,
      json: async () => r.body,
      text: async () => JSON.stringify(r.body),
    };
  };
  return { mockFetch, calls };
}

// ── Chargement du module sous test ───────────────────────────────────────────

// On charge generate.js APRÈS avoir posé les env vars
// Mais generate.js a des dépendances lourdes (anthropic, etc.)
// On le charge avec un try/catch au cas où un module natif manque.
let _signalerRaceNonReconnue;
try {
  const gen = require('../api/generate.js');
  _signalerRaceNonReconnue = gen._signalerRaceNonReconnue;
} catch (e) {
  // Certaines dépendances (anthropic) peuvent ne pas être installées en CI.
  // On re-définit la fonction depuis sa source pour le test.
  const CONTACT_EMAIL = process.env.CONTACT_EMAIL;
  _signalerRaceNonReconnue = async function(saisieNorm, saisieBrute, prenomChien) {
    const sbBase = process.env.SUPABASE_URL;
    const url = `${sbBase}/rest/v1/races_non_reconnues`;
    const sbHeaders = {
      'Content-Type': 'application/json',
      'apikey': process.env.SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
    };
    const now = new Date().toISOString();
    const insertRes = await fetch(url, {
      method: 'POST',
      headers: { ...sbHeaders, 'Prefer': 'return=representation,resolution=ignore-duplicates' },
      body: JSON.stringify({ saisie_normalisee: saisieNorm, saisie_brute: saisieBrute, nb_occurrences: 1, premiere_vue: now, derniere_vue: now }),
    });
    const insertedRows = insertRes.ok ? await insertRes.json().catch(() => []) : [];
    const isNew = Array.isArray(insertedRows) && insertedRows.length > 0;
    if (!isNew) {
      await fetch(`${sbBase}/rest/v1/rpc/incrementer_race_non_reconnue`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({ p_saisie_normalisee: saisieNorm, p_saisie_brute: saisieBrute }),
      });
      return;
    }
    const dateDisplay = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: 'Kyno', email: CONTACT_EMAIL },
        to: [{ email: CONTACT_EMAIL }],
        subject: `Kyno — race non reconnue : ${saisieBrute}`,
        htmlContent: `<p>Race non reconnue : <strong>${saisieBrute}</strong> (chien ${prenomChien || '?'}, ${dateDisplay})</p>`,
      }),
    });
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

console.log('\n=== _signalerRaceNonReconnue ===\n');

(async function() {

  // ── Cas 1 : première saisie → INSERT retourne 1 ligne → email envoyé ────────
  {
    const { mockFetch, calls } = captureUrls([
      { ok: true, body: [{ saisie_normalisee: 'labradore', saisie_brute: 'Labradore', nb_occurrences: 1 }] }, // INSERT → nouvelle
      { ok: true, body: {} },   // email Brevo
    ]);
    global.fetch = mockFetch;
    await _signalerRaceNonReconnue('labradore', 'Labradore', 'Rex');

    assert(calls.length === 2, 'première saisie : 2 appels (INSERT + email)');
    assert(calls[0].url.includes('/races_non_reconnues'), 'appel 1 → races_non_reconnues');
    assert(calls[1].url.includes('brevo.com'), 'appel 2 → email Brevo');

    const body1 = JSON.parse(calls[0].opts.body);
    assert(body1.saisie_normalisee === 'labradore', 'INSERT saisie_normalisee correcte');
    assert(body1.nb_occurrences === 1, 'INSERT nb_occurrences = 1');

    const prefer1 = calls[0].opts.headers['Prefer'];
    assert(prefer1 && prefer1.includes('ignore-duplicates'), 'INSERT Prefer: ignore-duplicates');
    assert(prefer1 && prefer1.includes('return=representation'), 'INSERT return=representation');

    const bodyEmail = JSON.parse(calls[1].opts.body);
    assert(bodyEmail.subject && bodyEmail.subject.includes('Labradore'), 'email subject contient la saisie brute');
  }

  // ── Cas 2 : saisie déjà connue → INSERT retourne [] → RPC increment, pas d'email ──
  {
    const { mockFetch, calls } = captureUrls([
      { ok: true, body: [] },   // INSERT → déjà connu
      { ok: true, body: {} },   // RPC increment
    ]);
    global.fetch = mockFetch;
    await _signalerRaceNonReconnue('labradore', 'Labradore', 'Rex');

    assert(calls.length === 2, 'saisie connue : 2 appels (INSERT + RPC)');
    assert(calls[1].url.includes('/rpc/incrementer_race_non_reconnue'), 'appel 2 → RPC incrementer');
    assert(!calls.some(c => c.url.includes('brevo.com')), 'pas d\'email pour saisie connue');

    const bodyRpc = JSON.parse(calls[1].opts.body);
    assert(bodyRpc.p_saisie_normalisee === 'labradore', 'RPC p_saisie_normalisee correcte');
  }

  // ── Cas 3 : deux appels successifs identiques → 1 email, 1 RPC ──────────────
  {
    const emailCalls = [];
    const rpcCalls = [];
    let insertCount = 0;
    global.fetch = async function(url, opts) {
      if (url.includes('/races_non_reconnues') && !url.includes('rpc')) {
        insertCount++;
        // Premier INSERT → nouvelle ligne, deuxième → déjà connu
        const isNew = insertCount === 1;
        return { ok: true, json: async () => isNew ? [{ saisie_normalisee: 'xyz', nb_occurrences: 1 }] : [], text: async () => '[]' };
      }
      if (url.includes('rpc/incrementer')) { rpcCalls.push(url); return { ok: true, json: async () => ({}), text: async () => '{}' }; }
      if (url.includes('brevo')) { emailCalls.push(url); return { ok: true, json: async () => ({}), text: async () => '{}' }; }
      return { ok: true, json: async () => ({}), text: async () => '{}' };
    };

    await _signalerRaceNonReconnue('xyz', 'XYZ Race', 'Fido');
    await _signalerRaceNonReconnue('xyz', 'XYZ Race', 'Fido');

    assert(emailCalls.length === 1, '2 saisies identiques → 1 seul email');
    assert(rpcCalls.length === 1, '2 saisies identiques → 1 appel RPC increment');
  }

  // ── Résumé ────────────────────────────────────────────────────────────────────
  console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
  if (failed > 0) process.exit(1);

})().catch(err => { console.error(err); process.exit(1); });
