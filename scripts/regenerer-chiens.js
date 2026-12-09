// scripts/regenerer-chiens.js
// Regénère les menus d'une liste de chiens (par ID) via le même pipeline
// que generate-menu-chien.js : Claude × 2 essais + garde-fous nutritionnels.
//
// Mode simulation (défaut) : génère, vérifie, affiche. N'écrit rien en base.
//                            N'envoie aucun e-mail. Sauvegarde le résultat
//                            dans scripts/.regen-preview.json.
// Mode --enregistrer        : LIT scripts/.regen-preview.json (aucune
//                             nouvelle génération Claude). Écrit en base les
//                             recettes validées lors de la simulation précédente.
//                             Pas d'e-mail envoyé.
//
// Lancement :
//   node --env-file=.env.local scripts/regenerer-chiens.js <id1> [id2 ...]
//   node --env-file=.env.local scripts/regenerer-chiens.js <id1> ... --enregistrer

'use strict';

const fs = require('fs');
const path = require('path');

const { genererMenuFoyer }   = require('../api/_lib/genererMenuChien');
const { verifierMenu }       = require('../api/_lib/verifierMenu');
const { besoinKcalJour }     = require('../api/_lib/energie');
const { kcalTotale }         = require('../api/_lib/calories');
const { enregistrerMenuChien } = require('../api/_lib/enregistrerMenuChien');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const PREVIEW_FILE = path.join(__dirname, '.regen-preview.json');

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

// ── Mode simulation ───────────────────────────────────────────────────────────

async function runSimulation() {
  console.log(`\n${'═'.repeat(64)}`);
  console.log('[MODE SIMULATION — aucune écriture en base, aucun e-mail]');
  console.log(`Chiens ciblés (${IDS.length}) : ${IDS.join(', ')}\n`);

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

  const parFoyer = {};
  for (const c of chiensCibles) {
    if (!parFoyer[c.user_email]) parFoyer[c.user_email] = [];
    parFoyer[c.user_email].push(c);
  }

  let totalOk = 0, totalEchec = 0;
  const previewFoyers = [];

  for (const [email, chiensLocaux] of Object.entries(parFoyer)) {
    const em = maskEmail(email);
    const noms = chiensLocaux.map(c => c.prenom_chien || c.id).join(', ');
    console.log(`\n${'═'.repeat(64)}`);
    console.log(`Foyer : ${em}  —  ${noms}`);

    const foyerRows = await fetchJson(
      `${SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}&select=*`
    );
    const foyer = foyerRows[0] || {};

    let pipelineResult;
    try {
      pipelineResult = await genererMenuFoyer(chiensLocaux, foyer);
    } catch (err) {
      console.error(`\n✗ Pipeline échoué pour ${em} : ${err.message}`);
      totalEchec += chiensLocaux.length;
      continue;
    }

    const { menuData, ciblesKcal, echecs, stats } = pipelineResult;
    console.log(`Pipeline : ${stats.resultat} (${stats.nbOk}/${stats.nbTotal} chiens, ${stats.tentatives} essai(s))`);

    // Afficher batch + courses du foyer
    if (Array.isArray(menuData.batch_cooking_commun) && menuData.batch_cooking_commun.length > 0) {
      console.log('\nBatch cooking commun :');
      menuData.batch_cooking_commun.forEach((s, i) => console.log(`  ${i + 1}. ${s}`));
    }
    if (Array.isArray(menuData.courses_commune) && menuData.courses_commune.length > 0) {
      console.log('\nListe de courses commune :');
      menuData.courses_commune.forEach(c => {
        const qte = c.quantite_semaine ? ` — ${c.quantite_semaine}` : '';
        console.log(`  · ${c.ingredient}${qte}`);
      });
    }

    for (const mc of menuData.chiens || []) {
      const chien = chiensLocaux.find(c => c.id === mc.chien_id);
      if (!chien) continue;
      afficherResultat(mc, chien, ciblesKcal);
      totalOk++;
    }

    for (const { chien, raisons2 } of echecs) {
      const chienSrc = chiensLocaux.find(c => c.id === chien.id);
      if (!chienSrc) continue;
      const nom = chienSrc.prenom_chien || chienSrc.id;
      console.log(`\n${'─'.repeat(64)}`);
      console.log(`✗ BLOQUÉ  ${nom}  (id : ${chienSrc.id})`);
      console.log('Raisons après 2 essais :');
      raisons2.forEach(r => console.log(`  → ${r}`));
      totalEchec++;
    }

    // Sauvegarder pour --enregistrer
    previewFoyers.push({ email, chiensCibles: chiensLocaux, menuData, ciblesKcal, echecs, stats });
  }

  console.log(`\n${'═'.repeat(64)}`);
  console.log(`Résultat global : ${totalOk} OK  |  ${totalEchec} ÉCHEC`);

  if (totalOk > 0) {
    const preview = { timestamp: new Date().toISOString(), ids: IDS, foyers: previewFoyers };
    fs.writeFileSync(PREVIEW_FILE, JSON.stringify(preview, null, 2), 'utf8');
    console.log(`\n[SIMULATION] Recettes sauvegardées dans ${PREVIEW_FILE}`);
    console.log(`Relance avec --enregistrer pour écrire en base ces ${totalOk} recette(s) validées.`);
  } else {
    console.log('\n[SIMULATION] Aucune recette valide — rien à enregistrer.');
  }
}

// ── Mode enregistrement ───────────────────────────────────────────────────────

async function runEnregistrement() {
  console.log(`\n${'═'.repeat(64)}`);
  console.log('[MODE ENREGISTREMENT — écrit en base, pas d\'e-mail]');

  if (!fs.existsSync(PREVIEW_FILE)) {
    console.error(`Fichier de prévisualisation introuvable : ${PREVIEW_FILE}`);
    console.error('Lance d\'abord la simulation (sans --enregistrer) pour générer ce fichier.');
    process.exit(1);
  }

  let preview;
  try {
    preview = JSON.parse(fs.readFileSync(PREVIEW_FILE, 'utf8'));
  } catch (e) {
    console.error(`Impossible de lire ${PREVIEW_FILE} : ${e.message}`);
    process.exit(1);
  }

  // Vérifier que les IDs correspondent
  const savedIds = new Set(preview.ids || []);
  const missingFromPreview = IDS.filter(id => !savedIds.has(id));
  if (missingFromPreview.length > 0) {
    console.error(`IDs absents de la simulation précédente : ${missingFromPreview.join(', ')}`);
    console.error('Relance la simulation avec ces IDs pour obtenir un fichier de prévisualisation à jour.');
    process.exit(1);
  }

  console.log(`Fichier simulation : ${preview.timestamp}`);
  console.log(`Chiens ciblés (${IDS.length}) : ${IDS.join(', ')}\n`);

  let nbEcrits = 0;

  for (const foyerData of preview.foyers || []) {
    const { email, chiensCibles, menuData, ciblesKcal } = foyerData;
    const em = maskEmail(email);

    // Ne traiter que les chiens demandés
    const chiensVises = (chiensCibles || []).filter(c => IDS.includes(c.id));
    if (chiensVises.length === 0) continue;

    console.log(`Foyer : ${em}`);

    // Réafficher le résumé de simulation
    for (const mc of menuData.chiens || []) {
      const chien = chiensVises.find(c => c.id === mc.chien_id);
      if (!chien) continue;
      afficherResultat(mc, chien, ciblesKcal);
    }

    // Enregistrer chaque chien via la fonction unifiée
    const chienMap = {};
    (chiensCibles || []).forEach(c => { chienMap[c.id] = c; });
    for (const mc of menuData.chiens || []) {
      const original = chienMap[mc.chien_id];
      if (!original || !IDS.includes(mc.chien_id)) continue;
      try {
        await enregistrerMenuChien(mc, original, { logPrefix: '[regen]' });
        console.log(`  ✓ ${original.prenom_chien || mc.chien_id} (${mc.chien_id}) — recette enregistrée`);
        nbEcrits++;
      } catch (e) {
        console.error(`  ✗ ${mc.chien_id} : ${e.message}`);
      }
    }

    // Enregistrer au niveau foyer (batch + courses)
    if ((menuData.chiens || []).length > 0) {
      try {
        await patchUser(email, {
          recettes:    (menuData.chiens || []).map(mc => mc.recette).filter(Boolean),
          batch_steps: menuData.batch_cooking_commun || [],
          courses:     menuData.courses_commune     || [],
          cout_semaine: menuData.cout_semaine || null,
          cout_indus:   menuData.cout_indus   || null,
          economie:     menuData.economie     || null,
          batch_time:   menuData.batch_time   || null,
        });
        console.log(`  ✓ foyer ${maskEmail(email)} — batch + courses mis à jour`);
        nbEcrits++;
      } catch (e) {
        console.error(`  ✗ foyer ${maskEmail(email)} : ${e.message}`);
      }
    }
  }

  console.log(`\n${nbEcrits} enregistrement(s) réussi(s).`);

  // Supprimer le fichier de prévisualisation après enregistrement réussi
  if (nbEcrits === patchQueue.length) {
    try { fs.unlinkSync(PREVIEW_FILE); } catch {}
    console.log('Fichier de prévisualisation supprimé.');
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  if (ENREGISTRER) {
    await runEnregistrement();
  } else {
    await runSimulation();
  }
}

main().catch(err => {
  console.error('\nErreur fatale :', err.message);
  process.exit(1);
});
