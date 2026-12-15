'use strict';

// api/connexion.js — Vérification du jeton de connexion en un clic.
//
// POST { action: 'verify', token }
//   → { ok: true,  action_link }   si le jeton est valide (et le marque utilisé)
//   → { ok: false, raison }        si expiré / déjà utilisé
//
// POST { action: 'resend', email }
//   → { success: true }            crée un nouveau jeton et envoie un email

const { genererJeton, hashJeton, estLimite } = require('./_lib/connexion-jeton');

const SITE_URL = process.env.SITE_URL
  || (process.env.VERCEL_BRANCH_URL ? 'https://' + process.env.VERCEL_BRANCH_URL : null)
  || (process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'https://monkyno.fr');

function reqBaseUrl(req) {
  const proto = ((req && req.headers && req.headers['x-forwarded-proto']) || 'https').split(',')[0].trim();
  const host  = (req && req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '';
  return host ? `${proto}://${host}` : SITE_URL;
}
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || 'colinemngl@gmail.com';

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const sbHeaders = () => ({
  'Content-Type': 'application/json',
  'apikey': SB_KEY,
  'Authorization': `Bearer ${SB_KEY}`,
});

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const { action, token, email } = req.body || {};

  // ── Renvoi d'un nouveau lien ───────────────────────────────────────────────
  if (action === 'resend') {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Email invalide' });
    }
    try {
      const result = await creerEtEnvoyerJeton(email, reqBaseUrl(req));
      if (result.rateLimite) {
        // Même message que l'adresse existe ou non (ne révèle pas l'inscription)
        return res.status(200).json({ success: false, raison: 'rate_limit' });
      }
      return res.status(200).json({ success: true });
    } catch (err) {
      console.error('[connexion] resend erreur:', err.message);
      return res.status(500).json({ error: 'Erreur serveur' });
    }
  }

  // ── Vérification du jeton ─────────────────────────────────────────────────
  if (!token) return res.status(400).json({ error: 'Jeton manquant' });

  const hash = hashJeton(token);
  const nowIso = new Date().toISOString();

  // Claim atomique : UPDATE uniquement si non expiré ET non utilisé.
  // Si 0 lignes retournées → le jeton est invalide, expiré ou déjà utilisé.
  const patchRes = await fetch(
    `${SB_URL}/rest/v1/connexion_jetons` +
    `?hash=eq.${encodeURIComponent(hash)}` +
    `&expire_le=gt.${encodeURIComponent(nowIso)}` +
    `&utilise_le=is.null`,
    {
      method: 'PATCH',
      headers: { ...sbHeaders(), 'Prefer': 'return=representation' },
      body: JSON.stringify({ utilise_le: nowIso }),
    }
  );

  const rangees = patchRes.ok ? await patchRes.json().catch(() => []) : [];
  if (!Array.isArray(rangees) || rangees.length === 0) {
    return res.status(200).json({ ok: false, raison: 'expire' });
  }

  const emailJeton = rangees[0].email;

  // S'assurer que l'utilisateur existe dans Supabase Auth et est confirmé
  await assurerUtilisateur(emailJeton);

  // Générer un lien de session Supabase (sans envoi d'e-mail)
  const actionLink = await genererLienSupabase(emailJeton, reqBaseUrl(req));
  if (!actionLink) {
    return res.status(500).json({ error: 'Impossible de créer la session' });
  }

  return res.status(200).json({ ok: true, action_link: actionLink });
};

// ── Helpers ───────────────────────────────────────────────────────────────────

async function assurerUtilisateur(email) {
  const res = await fetch(`${SB_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: sbHeaders(),
    body: JSON.stringify({ email, email_confirm: true }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // 422 / "email_exists" → utilisateur existant, c'est normal
    const code = body.code || body.error_code || '';
    if (res.status !== 422 && !code.includes('exists')) {
      throw new Error(`Création utilisateur (${res.status}): ${body.msg || body.message || code}`);
    }
  }
}

async function genererLienSupabase(email, baseUrl) {
  const redirectTo = (baseUrl || SITE_URL) + '/espace-client.html';

  // Log temporaire diagnostic #debug-connexion — à retirer après validation
  console.log('[connexion:debug] redirect_to envoyé à generate_link:', redirectTo);

  const res = await fetch(`${SB_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: sbHeaders(),
    body: JSON.stringify({
      type: 'magiclink',
      email,
      options: { redirect_to: redirectTo },
    }),
  });
  if (!res.ok) {
    console.error('[connexion] generate_link statut:', res.status);
    return null;
  }
  const data = await res.json().catch(() => ({}));
  const actionLink = data.action_link || data.properties?.action_link || null;

  // Log temporaire : redirect_to que Supabase a réellement encapsulé dans l'action_link
  if (actionLink) {
    try {
      const rdDecoded = new URL(actionLink).searchParams.get('redirect_to');
      console.log('[connexion:debug] redirect_to dans action_link Supabase:', rdDecoded || '(absent)');
    } catch (_) {
      console.log('[connexion:debug] action_link (début):', String(actionLink).slice(0, 120));
    }
  }

  return actionLink;
}

async function compterEnvoisRecents(email) {
  const depuis = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const res = await fetch(
    `${SB_URL}/rest/v1/connexion_jetons` +
    `?email=eq.${encodeURIComponent(email)}` +
    `&created_at=gt.${encodeURIComponent(depuis)}` +
    `&select=id`,
    { headers: sbHeaders() }
  );
  const rows = res.ok ? await res.json().catch(() => []) : [];
  return Array.isArray(rows) ? rows.length : 0;
}

async function creerEtEnvoyerJeton(email, baseUrl) {
  const nombre = await compterEnvoisRecents(email);
  if (estLimite(nombre)) return { rateLimite: true };

  const { raw, hash, expire_le } = genererJeton();

  const sbRes = await fetch(`${SB_URL}/rest/v1/connexion_jetons`, {
    method: 'POST',
    headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
    body: JSON.stringify({ email, hash, expire_le }),
  });
  if (!sbRes.ok) {
    const err = await sbRes.text().catch(() => '');
    throw new Error(`Enregistrement jeton (${sbRes.status}): ${err.slice(0, 100)}`);
  }

  const connexionUrl = `${baseUrl || SITE_URL}/connexion.html?t=${raw}`;

  const mailRes = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: CONTACT_EMAIL },
      to: [{ email, name: email }],
      subject: 'Ton nouveau lien de connexion Kyno',
      htmlContent: buildEmailRelance(connexionUrl),
      trackClicks: false,
    }),
  });
  if (!mailRes.ok) {
    const err = await mailRes.text().catch(() => '');
    throw new Error(`Envoi email relance (${mailRes.status}): ${err.slice(0, 100)}`);
  }
  return {};
}

function buildEmailRelance(connexionUrl) {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#FFF4E0;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF4E0;padding:32px 16px;">
  <tr><td align="center">
  <table width="600" cellpadding="0" cellspacing="0" border="0"
         style="max-width:600px;width:100%;background:#FFFFFF;border:3px solid #451A36;border-radius:20px;overflow:hidden;">
    <tr>
      <td style="padding:30px 32px 26px;">
        <h1 style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:700;color:#451A36;">
          Voici ton nouveau lien de connexion&nbsp;Kyno
        </h1>
        <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#451A36;">
          Clique sur le bouton ci-dessous pour acc&eacute;der &agrave; ton espace.
        </p>
        <table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
          <tr>
            <td bgcolor="#E5432F" style="border-radius:999px;border:3px solid #451A36;">
              <a href="${connexionUrl}"
                 style="display:inline-block;padding:14px 26px;color:#FFF4E0;font-family:Arial,Helvetica,sans-serif;font-size:17px;font-weight:700;text-decoration:none;white-space:nowrap;">
                Acc&eacute;der &agrave; mon espace
              </a>
            </td>
          </tr>
        </table>
        <p style="margin:0;font-size:13px;color:#6E4A63;">
          Ce lien est valable 7 jours et &agrave; usage unique.
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#FFF4E0;border-top:3px solid #E8DCC6;padding:16px 32px;font-size:13px;line-height:1.6;color:#6E4A63;font-family:Arial,Helvetica,sans-serif;">
        Kyno &middot; nutrition canine individualis&eacute;e &middot; Lyon, France<br>
        Une question&nbsp;? &Eacute;cris-nous &agrave;
        <a href="mailto:${CONTACT_EMAIL}" style="color:#451A36;text-decoration:none;">${CONTACT_EMAIL}</a>.
      </td>
    </tr>
  </table>
  </td></tr>
</table>
</body>
</html>`;
}
