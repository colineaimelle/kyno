'use strict';

// api/preouverture.js — Vérifie si le mode pré-ouverture est actif et si l'utilisateur est admin.
// POST (optionnel Authorization: Bearer <jwt>)
// → { active: false }                                     si MODE_PREOUVERTURE != '1'
// → { active: true, isAdmin: true }                       si email dans ADMIN_EMAILS (JWT vérifié)
// → { active: true, isAdmin: false, redirect: '/bientot.html' }  sinon

const { adminEmailFromReq } = require('./_lib/preouverture');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (process.env.MODE_PREOUVERTURE !== '1') {
    return res.json({ active: false });
  }

  const adminEmail = await adminEmailFromReq(req);
  if (adminEmail) {
    return res.json({ active: true, isAdmin: true });
  }

  return res.json({ active: true, isAdmin: false, redirect: '/bientot.html' });
};
