'use strict';

// _lib/preouverture.js — Guard pré-ouverture partagé.
// Vérifie cryptographiquement le JWT (HMAC-SHA256 + expiry) avant d'accorder l'accès admin.

const crypto = require('crypto');

function verifiedEmailFromJwt(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const parts = authHeader.slice(7).split('.');
  if (parts.length !== 3) return null;
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) return null; // sans secret on ne peut pas vérifier
  try {
    const sigInput = `${parts[0]}.${parts[1]}`;
    const sigReceived = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const sigExpected = crypto.createHmac('sha256', secret).update(sigInput).digest();
    if (sigReceived.length !== sigExpected.length || !crypto.timingSafeEqual(sigReceived, sigExpected)) return null;
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload.email || null;
  } catch {
    return null;
  }
}

// Retourne true si la requête doit être bloquée en mode pré-ouverture.
function isPreouverture(req) {
  if (process.env.MODE_PREOUVERTURE !== '1') return false;
  const email = verifiedEmailFromJwt(req.headers['authorization'] || '');
  if (!email) return true;
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return !adminEmails.includes(email.toLowerCase());
}

// Retourne l'email admin vérifié, ou null si non-admin / non vérifié.
function adminEmailFromReq(req) {
  if (process.env.MODE_PREOUVERTURE !== '1') return null;
  const email = verifiedEmailFromJwt(req.headers['authorization'] || '');
  if (!email) return null;
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return adminEmails.includes(email.toLowerCase()) ? email : null;
}

module.exports = { isPreouverture, adminEmailFromReq };
