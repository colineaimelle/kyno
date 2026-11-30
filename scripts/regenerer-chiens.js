// scripts/regenerer-chiens.js
// Regénère les menus d'une liste de chiens (par ID) via le même pipeline
// que generate-menu-chien.js : Claude × 2 essais + garde-fous nutritionnels.
//
// Mode simulation (défaut) : génère, vérifie, affiche. N'écrit rien en base.
//                            N'envoie aucun e-mail.
// Mode --enregistrer        : sauvegarde les recettes qui passent (recette,
//                             ingredients_grammes_crus, recette_verifiee=true,
//                             batch + courses du foyer). Pas d'e-mail envoyé.
//
// Lancement :
//   node --env-file=.env.local scripts/regenerer-chiens.js <id1> [id2 ...]
//   node --env-file=.env.local scripts/regenerer-chiens.js <id1> ... --enregistrer

'use strict';

const { genererMenuFoyer } = require('../api/_lib/genererMenuChien');
const { verifierMenu }     = require('../api/_lib/verifierMenu');
const { besoinKcalJour }   = require('../api/_lib/energie');
const { kcalTotale }       = require('../api/_lib/calories');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('SUPABASE_URL et SUPABASE_SERVICE_KEY requis dans .env.local');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY requis dans .env.local');
  process.exit(1);
}

const args        = process.argv.slice(2);
const ENREGISTRER = args.includes('--enregistrer');
const IDS         = args.filter(a => !a.startsWith('--') && /^[0-9a-f-]{36}$/i.test(a));

if (IDS.length === 0) {
  console.error('Usage : node --env-file=.env.local scripts/regenerer-chiens.js <id1> [id2 ...] [--enregistrer]');
  process.exit(1);
}

// ── Helpers Supabase ──────────────────────────────────────────────────────────

function sbHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
  };
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: sbHeaders() });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text().catch(() => '')}`);
  return res.json();
}

async function patchChien(id, fields) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/chien?id=eq.${encodeURIComponent(id)}`,
    { method: 'PATCH', headers: { ...sbHeaders(), Prefer: 'return=minimal' }, body: JSON.stringify(fields) }
  );
  if (!res.ok) throw new Error(`PATCH chien ${id}: ${await res.text().catch(() => '')}`);
}

async function patchUser(email, fields) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}`,
    { method: 'PATCH', headers: { ...sbHeaders(), Prefer: 'return=minimal' }, body: JSON.stringify(fields) }
  );
  if (!res.ok) throw new Error(`PATCH user: ${await res.text().catch(() => '')}`);
}

function maskEmail(email) {
  const p = (email || '').split('@');
  return p.length === 2 ? p[0].slice(0, 3) + '***@' + p[1] : '(inconnu)';
}

// ── Affichage détaillé d'un résultat ─────────────────────────────────────────

function afficherResultat(mc, chien, ciblesKcal) {
  const nom   = chien.prenom_chien || chien.id;
  const cible = ciblesKcal[chien.id] || 0;
  const ings  = Array.isArray(mc.ingredients_grammes_crus) ? mc.ingredients_grammes_crus : [];
  const { kcal } = ings.length ? kcalTotale(ings) : { kcal: 0 };

  const { ok, raisons } = verifierMenu(mc, chien, ciblesKcal);

  const cmv   = ings.find(i => /cmv|compl[eé]ment\s*min[eé]r/i.test(i.name) && (i.qty_g_jour || 0) > 0);
  const huile = ings.find(i => /huile/i.test(i.name) && (i.qty_g_jour || 0) > 0);
  const calcApport = Array.isArray(mc.apports) ? mc.apports.find(a => a.nom === 'Calcium') : null;

  const rec      = mc.recette || {};
  const ingrList = Array.isArray(rec.ingredients)
    ? rec.ingredients.map(i => `    · ${i.name} — ${i.qty}`).join('\n')
    : '    (aucun ingrédient)';

  const statut = ok ? '✓ OK' : '✗ ÉCHEC';
  console.log(`\n${'─'.repeat(64)}`);
  console.log(`${statut}  ${nom}  (id : ${chien.id})`);
  console.log(`Recette  : ${rec.titre || '—'}  |  Ration : ${rec.ration || '?'} g/repas`);
  console.log(`Ingrédients :\n${ingrList}`);
  console.log(`Kcal/jour : ${Math.round(kcal)} réels  vs  ${cible} cible`);
  console.log(`CMV      : ${cmv   ? cmv.name   + ' — ' + cmv.qty_g_jour   + ' g/j' : '⚠ ABSENT'}`);
  console.log(`Huile    : ${huile ? huile.name + ' — ' + huile.qty_g_jour + ' g/j' : '⚠ ABSENTE'}`);
  if (calcApport) {
    const pct = calcApport.pct != null
      ? calcApport.pct
      : Math.round((calcApport.valeur / calcApport.cible) * 100);
    console.log(`Calcium  : ${pct} % de la cible`);
  } else {
    console.log('Calcium  : non renseigné dans apports');
  }
  if (!ok) {
    console.log('Raisons d\'échec :');
    raisons.forEach(r => console.log(`  → ${r}`));
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n${'═'.repeat(64)}`);
  console.log(ENREGISTRER
    ? '[MODE ENREGISTREMENT — écrit en base, pas d\'e-mail]'
    : '[MODE SIMULATION — aucune écriture en base, aucun e-mail]');
  console.log(`Chiens ciblés (${IDS.length}) : ${IDS.join(', ')}\n`);

  // 1. Charger les chiens cibles
  const chiensCibles = await fetchJson(
    `${SUPABASE_URL}/rest/v1/chien?id=in.(${IDS.join(',')})&actif=eq.true&select=*`
  );

  if (chiensCibles.length === 0) {
    console.error('Aucun chien actif trouvé pour ces IDs. Vérifie les UUIDs et actif=true.');
    process.exit(1);
  }

  const foundIds = new Set(chiensCibles.map(c => c.id));
  const manquants = IDS.filter(id => !foundIds.has(id));
  if (manquants.length > 0) {
    console.warn(`⚠ ${manquants.length} ID(s) introuvable(s) ou inactif(s) : ${manquants.join(', ')}`);
  }

  // 2. Grouper par foyer
  const parFoyer = {};
  for (const c of chiensCibles) {
    if (!parFoyer[c.user_email]) parFoyer[c.user_email] = [];
    parFoyer[c.user_email].push(c);
  }

  let totalOk    = 0;
  let totalEchec = 0;
  const patchQueue = [];

  // 3. Pipeline par foyer
  for (const [email, chiensDuFoyer] of Object.entries(parFoyer)) {
    const em = maskEmail(email);
    const noms = chiensDuFoyer.map(c => c.prenom_chien || c.id).join(', ');
    console.log(`\n${'═'.repeat(64)}`);
    console.log(`Foyer : ${em}  —  ${noms}`);

    const foyerRows = await fetchJson(
      `${SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}&select=*`
    );
    const foyer = foyerRows[0] || {};

    let pipelineResult;
    try {
      // genererMenuFoyer n'envoie d'alertes que si ALERT_EMAIL est défini,
      // et de copies Coline que si COPIE_MENUS_COLINE=oui — ni l'un ni l'autre
      // n'est dans .env.local, donc aucun e-mail ne part en simulation ou en enregistrement.
      pipelineResult = await genererMenuFoyer(chiensDuFoyer, foyer);
    } catch (err) {
      console.error(`\n✗ Pipeline échoué pour ${em} : ${err.message}`);
      totalEchec += chiensDuFoyer.length;
      continue;
    }

    const { menuData, ciblesKcal, echecs, stats } = pipelineResult;
    console.log(`Pipeline : ${stats.resultat} (${stats.nbOk}/${stats.nbTotal} chiens, ${stats.tentatives} essai(s))`);

    // Chiens ayant passé la vérification
    for (const mc of menuData.chiens || []) {
      const chien = chiensDuFoyer.find(c => c.id === mc.chien_id);
      if (!chien) continue;
      afficherResultat(mc, chien, ciblesKcal);
      totalOk++;

      if (ENREGISTRER) {
        const chienPatch = {
          recette:              mc.recette || null,
          recette_verifiee:     true,
          derniere_generation:  new Date().toISOString().slice(0, 10),
        };
        if (mc.score_sante != null)                                             chienPatch.score_sante          = mc.score_sante;
        if (Array.isArray(mc.score_bullets) && mc.score_bullets.length)         chienPatch.score_bullets        = mc.score_bullets.slice(0, 3);
        if (mc.proteine_principale)                                             chienPatch.proteine_principale  = mc.proteine_principale;
        if (Array.isArray(mc.apports) && mc.apports.length)                     chienPatch.apports              = mc.apports;
        if (mc.batch_special)                                                   chienPatch.batch_special        = mc.batch_special;
        if (Array.isArray(mc.ingredients_grammes_crus) && mc.ingredients_grammes_crus.length)
                                                                                chienPatch.ingredients_grammes_crus = mc.ingredients_grammes_crus;
        patchQueue.push({ type: 'chien', id: chien.id, nom: chien.prenom_chien || chien.id, fields: chienPatch });
      }
    }

    // Chiens bloqués après 2 essais
    for (const { chien, raisons2 } of echecs) {
      const chienSrc = chiensDuFoyer.find(c => c.id === chien.id);
      if (!chienSrc) continue;
      const nom = chienSrc.prenom_chien || chienSrc.id;
      console.log(`\n${'─'.repeat(64)}`);
      console.log(`✗ BLOQUÉ  ${nom}  (id : ${chienSrc.id})`);
      console.log('Raisons après 2 essais :');
      raisons2.forEach(r => console.log(`  → ${r}`));
      totalEchec++;
    }

    // Foyer à patcher si au moins un chien passe
    if (ENREGISTRER && (menuData.chiens || []).length > 0) {
      patchQueue.push({
        type: 'user',
        email,
        fields: {
          recettes:    (menuData.chiens || []).map(mc => mc.recette).filter(Boolean),
          batch_steps: menuData.batch_cooking_commun || [],
          courses:     menuData.courses_commune     || [],
          cout_semaine: menuData.cout_semaine || null,
          cout_indus:   menuData.cout_indus   || null,
          economie:     menuData.economie     || null,
          batch_time:   menuData.batch_time   || null,
          // menu_envoye intentionnellement absent — aucun e-mail déclenché
        },
      });
    }
  }

  // 4. Résumé
  console.log(`\n${'═'.repeat(64)}`);
  console.log(`Résultat global : ${totalOk} OK  |  ${totalEchec} ÉCHEC`);

  if (!ENREGISTRER) {
    console.log('\n[SIMULATION] Rien n\'écrit en base.');
    if (totalOk > 0) {
      console.log(`Relance avec --enregistrer pour sauvegarder les ${totalOk} recette(s) validées.`);
    }
    return;
  }

  // 5. Écriture en base
  if (patchQueue.length === 0) {
    console.log('Aucune recette valide à enregistrer.');
    return;
  }

  console.log('\nEnregistrement en base...');
  let nbEcrits = 0;
  for (const item of patchQueue) {
    try {
      if (item.type === 'chien') {
        await patchChien(item.id, item.fields);
        console.log(`  ✓ ${item.nom} (${item.id}) — recette + recette_verifiee=true`);
      } else {
        await patchUser(item.email, item.fields);
        console.log(`  ✓ foyer ${maskEmail(item.email)} — batch + courses mis à jour`);
      }
      nbEcrits++;
    } catch (e) {
      console.error(`  ✗ Erreur : ${e.message}`);
    }
  }
  console.log(`\n${nbEcrits}/${patchQueue.length} enregistrement(s) réussi(s).`);
}

main().catch(err => {
  console.error('\nErreur fatale :', err.message);
  process.exit(1);
});
