'use strict';

const crypto = require('crypto');

const DUREE_JOURS = 7;

function genererJeton() {
  const raw = crypto.randomBytes(32).toString('base64url');
  const hash = hashJeton(raw);
  const expire_le = new Date(Date.now() + DUREE_JOURS * 24 * 60 * 60 * 1000).toISOString();
  return { raw, hash, expire_le };
}

function hashJeton(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

// Vérifie une rangée DB (ou null). Ne touche pas la base.
function verifierRangee(rangee) {
  if (!rangee) return { ok: false, raison: 'expire' };
  if (rangee.utilise_le) return { ok: false, raison: 'utilise' };
  if (!rangee.expire_le || new Date(rangee.expire_le) < new Date()) {
    return { ok: false, raison: 'expire' };
  }
  return { ok: true };
}

const MAX_ENVOIS_HEURE = 3;

function estLimite(nombreEnvoisRecents) {
  return nombreEnvoisRecents >= MAX_ENVOIS_HEURE;
}

module.exports = { genererJeton, hashJeton, verifierRangee, estLimite, MAX_ENVOIS_HEURE };
