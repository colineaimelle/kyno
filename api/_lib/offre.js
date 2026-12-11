'use strict';

// api/_lib/offre.js
// Source unique des droits par offre.
// lireOffre(authHeader) → lit la ligne user depuis Supabase (async).
// droits(offre)         → calcule les droits (pure, testable sans réseau).
// computeLimiteChat(offre) → limite de messages/jour (pure).

const {
  MSG_LIMIT_PREMIERS_JOURS,
  MSG_LIMIT_KYNO,
  MSG_LIMIT_KYNO_PLUS,
  MSG_LIMIT_DUREE_JOURS,
} = require('./constantes');

const FORMULES_VALIDES = new Set(['gratuit', 'kyno', 'kyno_plus']);

// ── droits ────────────────────────────────────────────────────────────────────
// Entrée : objet offre (colonnes user : formule, fondateur, subscription_started_at…)
// Sortie : objet de droits (pure function — pas de réseau).
function droits(offre = {}) {
  const f = FORMULES_VALIDES.has(offre.formule) ? offre.formule : 'gratuit';
  const isPlus = f === 'kyno_plus';
  return {
    formule:              f,
    fondateur:            offre.fondateur === true,
    nb_objectifs:         isPlus ? Infinity : 1,
    historique_semaines:  isPlus ? 4 : 0,
    courbe_poids:         isPlus,
    placard:              isPlus,
    rapport_veto:         isPlus,
    chat_par_jour:        computeLimiteChat(offre),
  };
}

// ── computeLimiteChat ─────────────────────────────────────────────────────────
// Renvoie la limite de messages du chat pour ce chien/jour.
// Pendant MSG_LIMIT_DUREE_JOURS après subscription_started_at : limite généreuse.
// Après : kyno_plus → 20, tous les autres → 5.
function computeLimiteChat(offre = {}) {
  const f = FORMULES_VALIDES.has(offre.formule) ? offre.formule : 'gratuit';
  if (!offre.subscription_started_at) return MSG_LIMIT_PREMIERS_JOURS;
  const daysSince = (Date.now() - new Date(offre.subscription_started_at).getTime()) / 86400000;
  if (daysSince <= MSG_LIMIT_DUREE_JOURS) return MSG_LIMIT_PREMIERS_JOURS;
  return f === 'kyno_plus' ? MSG_LIMIT_KYNO_PLUS : MSG_LIMIT_KYNO;
}

// ── lireOffre ─────────────────────────────────────────────────────────────────
// Lit formule + champs abonnement depuis Supabase à partir du JWT.
// Renvoie { formule: 'gratuit' } si JWT invalide ou profil absent.
async function lireOffre(authHeader) {
  const email = _emailFromJwt(authHeader);
  if (!email) return { formule: 'gratuit' };

  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/user` +
    `?email=eq.${encodeURIComponent(email)}` +
    `&select=formule,subscription_started_at,periode,fondateur,echeance,paiement_statut` +
    `&limit=1`,
    {
      headers: {
        'apikey':        process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
      },
    }
  );
  if (!res.ok) return { formule: 'gratuit' };
  const rows = await res.json().catch(() => []);
  return rows[0] || { formule: 'gratuit' };
}

// ── _emailFromJwt ─────────────────────────────────────────────────────────────
function _emailFromJwt(authHeader) {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  try {
    const base64  = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
    return payload.email || null;
  } catch {
    return null;
  }
}

module.exports = { droits, computeLimiteChat, lireOffre };
