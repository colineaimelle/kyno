'use strict';

// Vérifie toutes les 15 minutes les chiens enregistrés sans rapport_html.
// Déclenché par Vercel Cron (vercel.json). Requiert CRON_SECRET sur Vercel.
// La table chien doit avoir une colonne created_at (DEFAULT now() — standard Supabase).

const CONTACT_EMAIL = process.env.CONTACT_EMAIL || 'bonjour@monkyno.fr';

module.exports = async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[cron-orphelins] CRON_SECRET non défini — requête refusée');
    return res.status(401).json({ error: 'Non autorisé' });
  }
  if (req.headers['authorization'] !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Non autorisé' });
  }

  // Nettoyage RGPD : suppression des adresses IP de rate_limit_logs de plus de 7 jours
  const septJoursAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/rate_limit_logs?created_at=lt.${encodeURIComponent(septJoursAgo)}`,
    {
      method: 'DELETE',
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
      },
    }
  ).then(r => { if (!r.ok) console.warn('[cron-orphelins] nettoyage rate_limit_logs HTTP', r.status); })
   .catch(e => console.warn('[cron-orphelins] nettoyage rate_limit_logs:', e.message));

  const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  const sbRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien` +
    `?rapport_html=is.null&rapport_genere_le=is.null` +
    `&actif=eq.true` +
    `&created_at=lt.${encodeURIComponent(tenMinsAgo)}` +
    `&select=prenom_chien,race,user_email,ordre,created_at` +
    `&limit=10`,
    {
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
      },
    }
  ).catch(e => { console.error('[cron-orphelins] fetch Supabase:', e.message); return null; });

  if (!sbRes || !sbRes.ok) {
    const err = sbRes ? await sbRes.text().catch(() => '') : 'fetch échoué';
    console.error('[cron-orphelins] erreur Supabase:', sbRes?.status, err.slice(0, 200));
    return res.status(200).json({ orphelins: 0, error: 'requête Supabase échouée' });
  }

  const orphelins = await sbRes.json().catch(() => []);
  if (!orphelins.length) {
    return res.status(200).json({ orphelins: 0 });
  }

  console.warn('[cron-orphelins]', orphelins.length, 'rapport(s) manquant(s):', orphelins.map(c => `${c.prenom_chien}/${c.race}`).join(', '));

  const alertDest = process.env.ALERT_EMAIL;
  if (!alertDest) {
    console.warn('[cron-orphelins] ALERT_EMAIL non défini — alerte non envoyée');
    return res.status(200).json({ orphelins: orphelins.length, alerte: false });
  }

  const lignes = orphelins.map(c => {
    const date = c.created_at ? new Date(c.created_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : '?';
    return `<li><strong>${c.prenom_chien || '?'}</strong> (${c.race || '?'}) — ${c.user_email} — ordre ${c.ordre} — enregistré le ${date}</li>`;
  }).join('');

  const alertRes = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: alertDest },
      to: [{ email: alertDest, name: 'Coline' }],
      subject: `Kyno — ${orphelins.length} rapport(s) non générés`,
      htmlContent: `<p>${orphelins.length} chien(s) enregistré(s) depuis plus de 10 minutes sans rapport nutritionnel :</p><ul>${lignes}</ul><p>Vérifier les logs Vercel pour ces profils et relancer si nécessaire.</p>`,
    }),
  }).catch(e => { console.error('[cron-orphelins] envoi alerte:', e.message); return null; });

  if (alertRes && !alertRes.ok) {
    const body = await alertRes.text().catch(() => '');
    console.error('[cron-orphelins] Brevo erreur:', alertRes.status, body.slice(0, 100));
  }

  return res.status(200).json({ orphelins: orphelins.length, alerte: true });
};
