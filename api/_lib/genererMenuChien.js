// api/lib/genererMenuChien.js
// Pipeline unique de génération de menu (§1 du brief garde-fous).
// Appelé par cron-menu.js, generate-menu-chien.js, chat.js, magic-link.js.
//
// genererMenuFoyer(chiens, foyer, options)
//   chiens   : tableau de lignes Supabase table `chien` (tous les chiens actifs du foyer)
//   foyer    : ligne Supabase table `user`
//   options  : { saison? }
//
// Retourne { menuData, ciblesKcal, echecs, stats }
//   menuData   : JSON parsé + ajusté (uniquement les chiens ayant passé la vérif)
//   ciblesKcal : { [chien_id]: number }
//   echecs     : [{ chien, raisons1, raisons2 }] — chiens bloqués après 2 essais
//   stats      : { tentatives: 1|2, resultat: 'ok'|'partiel'|'bloque' }
//
// Lance une exception sur erreur d'API Anthropic.

const { getSaison, buildMultiDogMenuPrompt, ajusterRations } = require('./menuGen');
const { besoinKcalJour } = require('./energie');
const { reglesPourChien } = require('./regles');
const { MODELE_CLAUDE } = require('./modele');
const { verifierMenu }   = require('./verifierMenu');
const { kcalTotale }     = require('./calories');
const { filtrerMenuComplements } = require('./complements');
const { injecterDoseCMV } = require('./cmv');

const MAX_TOKENS = 8000;

// ── Appel Claude ─────────────────────────────────────────────────────────────
async function appelClaude(chiens, foyer, saison, ciblesKcal, label) {
  const systemPrompt = buildMultiDogMenuPrompt(chiens, foyer, saison, ciblesKcal);
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODELE_CLAUDE,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      messages: [{ role: 'user', content: 'Génère le menu au format JSON demandé. Uniquement le JSON, sans balises markdown.' }],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Erreur Claude ${res.status} (${label})`);
  }

  const result = await res.json();
  let raw = result.content[0].text.trim()
    .replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '');
  const fi = raw.indexOf('{');
  const la = raw.lastIndexOf('}');
  if (fi < 0 || la < 0) throw new Error(`JSON introuvable dans la réponse Claude (${label})`);
  if (fi > 0 || la < raw.length - 1) raw = raw.slice(fi, la + 1);

  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (e) { throw new Error(`Parsing JSON échoué (${label}) : ${e.message}`); }

  if (!Array.isArray(parsed.chiens) || !parsed.chiens.length) {
    throw new Error(`Champ "chiens" manquant dans la réponse Claude (${label})`);
  }

  return parsed;
}

// ── Vérification de tous les chiens d'un menuData ───────────────────────────
function verifierTous(menuData, chiens, ciblesKcal) {
  const chienMap = {};
  chiens.forEach(c => { chienMap[c.id] = c; });

  const passes = [];
  const echecs = [];

  for (const mc of menuData.chiens) {
    const chien = chienMap[mc.chien_id] || chienMap[String(mc.chien_id)];
    if (!chien) {
      echecs.push({ mc, chien: { id: mc.chien_id, prenom_chien: mc.chien_id }, raisons: [`chien_id ${mc.chien_id} non trouvé dans le foyer`] });
      continue;
    }
    const { ok, raisons } = verifierMenu(mc, chien, ciblesKcal);
    if (ok) {
      passes.push({ mc, chien });
    } else {
      echecs.push({ mc, chien, raisons });
    }
  }
  return { passes, echecs };
}

// ── Email d'alerte menu bloqué ───────────────────────────────────────────────
async function envoyerAlerteBloquage(chien, ciblesKcal, raisons1, raisons2) {
  const alertEmail = process.env.ALERT_EMAIL;
  if (!alertEmail) {
    console.warn('[gen-foyer] ALERT_EMAIL non défini — alerte non envoyée');
    return;
  }
  const nom    = chien.prenom_chien || chien.id;
  const cible  = ciblesKcal[chien.id] || '?';
  const lignes1 = raisons1.map(r => `<li>${r}</li>`).join('');
  const lignes2 = raisons2.map(r => `<li>${r}</li>`).join('');

  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: alertEmail },
      to: [{ email: alertEmail, name: 'Coline' }],
      subject: `Menu bloqué : ${nom}`,
      htmlContent: `<h2>Menu bloqué après 2 essais : ${nom}</h2>
<p><b>Chien ID :</b> ${chien.id}</p>
<p><b>Cible énergétique :</b> ${cible} kcal/jour</p>
<h3>Essai 1</h3><ul>${lignes1}</ul>
<h3>Essai 2</h3><ul>${lignes2}</ul>`,
    }),
  }).catch(e => console.error('[gen-foyer] envoi alerte bloquage échoué :', e.message));
}


// ── Pipeline principal ───────────────────────────────────────────────────────
async function genererMenuFoyer(chiensRaw, foyer, options = {}) {
  const saison = options.saison || getSaison();

  // foyer.environnement n'est pas sur la ligne chien — on l'injecte une fois ici
  // pour que reglesPourChien, verifierMenu et menuGen voient tous la même valeur.
  const env = (foyer && foyer.environnement) || '';
  const chiens = env
    ? chiensRaw.map(c => Object.assign({}, c, { environnement: env }))
    : chiensRaw;

  // 1. Cibles énergétiques
  const ciblesKcal = {};
  for (const c of chiens) {
    const reglesC = reglesPourChien(c, new Date());
    const hiverBoost = reglesC.some(r => r.id === 'saison-hiver');
    const besoin = besoinKcalJour(c, { hiverBoost });
    if (besoin) {
      ciblesKcal[c.id] = besoin;
      console.log(`[energie] ${c.prenom_chien||c.id} — cible : ${besoin} kcal/jour`);
    }
  }

  const chienMap = {};
  chiens.forEach(c => { chienMap[c.id] = c; });

  // 2. Essai 1 — génération + ajustement + vérification
  const menuData1    = await appelClaude(chiens, foyer, saison, ciblesKcal, 'essai 1');
  const menuData1adj = ajusterRations(menuData1, chienMap, ciblesKcal);
  const { passes: passes1, echecs: echecs1 } = verifierTous(menuData1adj, chiens, ciblesKcal);

  let menuDataFinal;
  let echecs = [];
  let tentatives = 1;

  if (echecs1.length === 0) {
    // Tout passe du premier coup
    menuDataFinal = menuData1adj;
    console.log(`[gen-foyer] Réussi du premier coup (${chiens.map(c=>c.prenom_chien||c.id).join(', ')})`);
  } else {
    // 3. Essai 2 — régénération complète
    tentatives = 2;
    const nomsEchec = echecs1.map(e => e.chien.prenom_chien || e.chien.id).join(', ');
    console.warn(`[gen-foyer] Essai 1 échoué pour : ${nomsEchec} — régénération`);

    const menuData2    = await appelClaude(chiens, foyer, saison, ciblesKcal, 'essai 2');
    const menuData2adj = ajusterRations(menuData2, chienMap, ciblesKcal);
    const { passes: passes2, echecs: echecs2 } = verifierTous(menuData2adj, chiens, ciblesKcal);

    menuDataFinal = menuData2adj;

    if (echecs2.length === 0) {
      console.log(`[gen-foyer] Réussi au deuxième essai`);
    } else {
      const nomsBloque = echecs2.map(e => e.chien.prenom_chien || e.chien.id).join(', ');
      console.error(`[gen-foyer] Bloqué après 2 essais : ${nomsBloque}`);

      for (const e2 of echecs2) {
        const e1 = echecs1.find(e => e.chien.id === e2.chien.id);
        echecs.push({
          chien:    e2.chien,
          raisons1: e1 ? e1.raisons : ['—'],
          raisons2: e2.raisons,
        });
      }

      // Retirer les chiens bloqués du menuData final
      const blockedIds = new Set(echecs.map(e => e.chien.id));
      menuDataFinal = {
        ...menuData2adj,
        chiens: menuData2adj.chiens.filter(mc => !blockedIds.has(mc.chien_id)),
      };
      // Si des chiens ont été retirés, reconstruire les courses depuis les restants
      if (menuDataFinal.chiens.length > 0 && menuDataFinal.chiens.length < menuData2adj.chiens.length) {
        menuDataFinal = ajusterRations(menuDataFinal, chienMap, ciblesKcal);
      }

      // Alertes pour chaque chien bloqué
      for (const e of echecs) {
        await envoyerAlerteBloquage(e.chien, ciblesKcal, e.raisons1, e.raisons2);
      }
    }
  }

  // 3.5. Filtre post-génération : retirer les compléments du référentiel "retiré"
  filtrerMenuComplements(menuDataFinal);

  // 3.55. Injection de la dose CMV Vit'i5 (calcul déterministe côté serveur)
  injecterDoseCMV(menuDataFinal, chienMap);

  // 3.6. Annoter les mc passants avec les valeurs nutritionnelles vérifiées (stockées sur le chien)
  if (menuDataFinal.chiens && menuDataFinal.chiens.length > 0) {
    const todayApports = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    for (const mc of menuDataFinal.chiens) {
      const c = chienMap[mc.chien_id];
      if (!c) continue;
      const { kcal: kcalRec } = kcalTotale(mc.ingredients_grammes_crus || []);
      if (kcalRec > 0) {
        mc.cible_kcal_jour    = ciblesKcal[mc.chien_id] || null;
        mc.kcal_jour_recette  = Math.round(kcalRec);
        mc.poids_reference_kg = parseFloat(c.poids_ideal) > 0 ? parseFloat(c.poids_ideal) : parseFloat(c.poids);
        mc.apports_calcules_le = todayApports;
      }
    }
  }

  const nbOk     = menuDataFinal.chiens ? menuDataFinal.chiens.length : 0;
  const nbTotal  = chiens.length;
  const resultat = echecs.length === 0 ? 'ok' : (nbOk > 0 ? 'partiel' : 'bloque');

  return {
    menuData: menuDataFinal,
    ciblesKcal,
    echecs,
    stats: { tentatives, resultat, nbOk, nbTotal },
  };
}

module.exports = { genererMenuFoyer };
