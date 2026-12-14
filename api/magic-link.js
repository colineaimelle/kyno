// api/magic-link.js
// Envoie le lien magique Supabase à l'email fourni.
// Si le foyer a des chiens sans menu, génère le menu initial (synchrone).

const { genererMenuFoyer }     = require('./_lib/genererMenuChien');
const { enregistrerMenuChien } = require('./_lib/enregistrerMenuChien');
const { getSaison }            = require('./_lib/menuGen');

function supabaseHeaders(withContentType) {
  const h = {
    'apikey': process.env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`
  };
  if (withContentType) h['Content-Type'] = 'application/json';
  return h;
}

module.exports = async function handler(req, res) {

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email manquant' });

    // ── 1. Envoyer le lien magique via Supabase Auth ──────
    const proto = ((req.headers['x-forwarded-proto'] || 'https').split(',')[0]).trim();
    const host  = req.headers['x-forwarded-host'] || req.headers.host || '';
    const origin = host ? `${proto}://${host}` : (process.env.SITE_URL || '');
    const redirectTo = `${origin}/espace-client.html`;

    const magicLinkResponse = await fetch(`${process.env.SUPABASE_URL}/auth/v1/otp`, {
      method: 'POST',
      headers: supabaseHeaders(true),
      body: JSON.stringify({
        email,
        create_user: true,
        options: { email_redirect_to: redirectTo }
      })
    });

    if (!magicLinkResponse.ok) {
      const err = await magicLinkResponse.json().catch(() => ({}));
      console.error('[magic-link] erreur envoi magic link:', err);
      return res.status(500).json({ error: 'Impossible d\'envoyer le lien de connexion', detail: err });
    }

    // ── 2. Génération du menu initial si des chiens n'ont pas encore de menu ──
    try {
      await genererMenuInitialFoyer(email);
    } catch (menuErr) {
      // Non bloquant : le lien a déjà été envoyé
      console.error('[magic-link] erreur génération menu:', menuErr.message);
    }

    return res.status(200).json({ success: true });

  } catch (error) {
    console.error('[magic-link] erreur:', error.message);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'Erreur serveur', message: error.message });
    }
  }
};

// ── GÉNÉRATION DU MENU INITIAL ────────────────────────────────
async function genererMenuInitialFoyer(email) {
  const foyerRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}&select=*&limit=1`,
    { headers: supabaseHeaders(false) }
  );
  const foyerRows = await foyerRes.json().catch(() => []);
  if (!foyerRows.length) return;
  const foyer = foyerRows[0];

  // Chiens actifs sans menu (derniere_generation null)
  const chiensRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?user_email=eq.${encodeURIComponent(email)}&actif=eq.true&derniere_generation=is.null&select=*`,
    { headers: supabaseHeaders(false) }
  );
  const chiens = await chiensRes.json().catch(() => []);
  if (!chiens.length) return;

  const saison = getSaison();
  const { menuData, stats } = await genererMenuFoyer(chiens, foyer, { saison });

  if (stats.resultat === 'bloque') {
    console.warn(`[magic-link] menu bloqué pour ${email}`);
    return;
  }

  const chienMap = {};
  chiens.forEach(c => { chienMap[c.id] = c; });
  const today = new Date().toISOString().slice(0, 10);

  await Promise.all((menuData.chiens || []).map(mc => {
    const original = chienMap[mc.chien_id] || {};
    return enregistrerMenuChien(mc, original, { aujourd_hui: today, logPrefix: '[magic-link]' });
  }));

  console.log(`[magic-link] menu initial généré pour ${email} (${stats.nbOk}/${stats.nbTotal} chiens)`);
}
