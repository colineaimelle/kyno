'use strict';

// _lib/preouverture.js — Guard pré-ouverture partagé.
// Vérifie la session via l'API Supabase Auth (auth.getUser) avant d'accorder l'accès admin.
// Compatible avec les projets Supabase utilisant des clés asymétriques (pas de SUPABASE_JWT_SECRET requis).

async function verifiedEmailFromSupabase(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) return null;
  try {
    const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const user = await res.json().catch(() => null);
    return (user && user.email) ? user.email : null;
  } catch {
    return null;
  }
}

// Retourne true si la requête doit être bloquée en mode pré-ouverture.
async function isPreouverture(req) {
  if (process.env.MODE_PREOUVERTURE !== '1') return false;
  const email = await verifiedEmailFromSupabase(req.headers['authorization'] || null);
  if (!email) return true;
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return !adminEmails.includes(email.toLowerCase());
}

// Retourne l'email admin vérifié, ou null si non-admin / non vérifié.
async function adminEmailFromReq(req) {
  if (process.env.MODE_PREOUVERTURE !== '1') return null;
  const email = await verifiedEmailFromSupabase(req.headers['authorization'] || null);
  if (!email) return null;
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  return adminEmails.includes(email.toLowerCase()) ? email : null;
}

module.exports = { isPreouverture, adminEmailFromReq };
