// api/_lib/enregistrerMenuChien.js
// Fonction unique d'enregistrement d'un menu chien vérifié en Supabase.
// Appelée par cron-menu.js, generate-menu-chien.js, magic-link.js, chat.js, regenerer-chiens.js.
//
// enregistrerMenuChien(mc, chienOriginal, options)
//   mc            : entrée chiens[i] du JSON final (après ajusterRations + annotations step 3.5)
//   chienOriginal : ligne Supabase du chien AVANT la mise à jour (pour détecter 1er menu + objectifs)
//   options       : { aujourd_hui?, logPrefix? }

const { lireObjectifs } = require('./objectifs');

const MOTS_LEGUME = [
  'carotte', 'courge', 'potimarron', 'courgette', 'brocoli', 'epinard',
  'betterave', 'panais', 'celeri', 'chou', 'blette', 'haricot', 'concombre',
  'petits pois', 'asperge', 'topinambour', 'patate', 'pomme de terre',
];

async function enregistrerMenuChien(mc, chienOriginal, options = {}) {
  const today = options.aujourd_hui || new Date().toISOString().slice(0, 10);
  const prefix = options.logPrefix || '[enreg-chien]';

  const chienPatch = { derniere_generation: today };
  if (mc.recette)                                                          chienPatch.recette             = mc.recette;
  if (mc.recette)                                                          chienPatch.recette_verifiee    = true;
  if (mc.score_sante != null)                                              chienPatch.score_sante         = mc.score_sante;
  if (Array.isArray(mc.score_bullets) && mc.score_bullets.length)         chienPatch.score_bullets       = mc.score_bullets.slice(0, 3);
  if (mc.proteine_principale)                                              chienPatch.proteine_principale = mc.proteine_principale;
  if (Array.isArray(mc.apports) && mc.apports.length)                     chienPatch.apports             = mc.apports;
  if (mc.batch_special)                                                    chienPatch.batch_special       = mc.batch_special;
  if (Array.isArray(mc.ingredients_grammes_crus) && mc.ingredients_grammes_crus.length)
                                                                           chienPatch.ingredients_grammes_crus = mc.ingredients_grammes_crus;
  if (mc.cible_kcal_jour)      chienPatch.cible_kcal_jour      = mc.cible_kcal_jour;
  if (mc.kcal_jour_recette)    chienPatch.kcal_jour_recette    = mc.kcal_jour_recette;
  if (mc.poids_reference_kg)   chienPatch.poids_reference_kg   = mc.poids_reference_kg;
  if (mc.apports_calcules_le)  chienPatch.apports_calcules_le  = mc.apports_calcules_le;

  await _patchChienSupabase(mc.chien_id, chienPatch, prefix);

  if (process.env.COPIE_MENUS_COLINE === 'oui' && process.env.BREVO_API_KEY) {
    await _envoyerCopieMail(mc, chienOriginal).catch(e =>
      console.error(`${prefix} copie email échouée (${mc.chien_id}):`, e.message)
    );
  }
}

async function _patchChienSupabase(chienId, fields, prefix) {
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?id=eq.${encodeURIComponent(chienId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify(fields),
    }
  );
  if (!res.ok) {
    const e = await res.text().catch(() => '');
    console.error(`${prefix || '[enreg-chien]'} PATCH chien ${chienId} (${res.status}):`, e);
    throw new Error(`PATCH chien échoué (${res.status})`);
  }
}

async function _envoyerCopieMail(mc, chienOriginal) {
  const to = process.env.ALERT_EMAIL || 'colinemngl@gmail.com';
  const prenom = chienOriginal.prenom_chien || 'Chien';
  const estPremier = !chienOriginal.recette;
  const sujet = estPremier
    ? `Copie — 1er menu : ${prenom}`
    : `Copie — menu régénéré : ${prenom}`;

  const objectifs = lireObjectifs(chienOriginal.objectifs || []);
  const cibleKcal   = mc.cible_kcal_jour   || chienOriginal.cible_kcal_jour   || '—';
  const kcalRecette = mc.kcal_jour_recette  || '—';
  const totalGJour  = Array.isArray(mc.ingredients_grammes_crus)
    ? Math.round(mc.ingredients_grammes_crus.reduce((s, i) => s + (i.qty_g_jour || 0), 0))
    : 0;

  const moisNom = ['janvier','février','mars','avril','mai','juin','juillet',
    'août','septembre','octobre','novembre','décembre'][new Date().getMonth()];

  const legumes = Array.isArray(mc.ingredients_grammes_crus)
    ? mc.ingredients_grammes_crus
        .filter(i => MOTS_LEGUME.some(m => (i.name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').includes(m)))
        .map(i => i.name)
    : [];

  const htmlContent = `<h2>${sujet}</h2>
<ul>
  <li><b>Prénom :</b> ${prenom}</li>
  <li><b>Objectifs :</b> ${objectifs.length ? objectifs.join(', ') : '—'}</li>
  <li><b>Cible kcal/jour :</b> ${cibleKcal} kcal</li>
  <li><b>Kcal/jour recette :</b> ${kcalRecette} kcal</li>
  <li><b>Repas/jour :</b> 2 (matin et soir)</li>
  <li><b>Total g/jour :</b> ${totalGJour} g</li>
  <li><b>Légumes utilisés (${moisNom}) :</b> ${legumes.length ? legumes.join(', ') : '—'}</li>
</ul>`;

  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: 'colinemngl@gmail.com' },
      to: [{ email: to, name: 'Kyno Admin' }],
      subject: sujet,
      htmlContent,
    }),
  });
}

module.exports = { enregistrerMenuChien };
