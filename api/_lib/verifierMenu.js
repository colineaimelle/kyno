// api/lib/verifierMenu.js
// Vérification nutritionnelle d'un menu généré.
// Renvoie { ok: true } ou { ok: false, raisons: string[] }.

const { kcalTotale } = require('./calories');
const { getTermesExclus, detecterTermeInterdit } = require('./allergenes');
const { legumeFraisHorsSaison, estInterditAbsolu } = require('./saisons');
const {
  matchRace, reglesPourChien,
  RACES_CUIVRE, RACES_OXALATE, RACES_GLUTEN, RACES_COEUR_TAURINE,
} = require('./regles');
const {
  TOLERANCE_KCAL_PCT,
  RATION_G_PAR_KG_MIN,
  RATION_G_PAR_KG_MAX,
  DENSITE_KCAL_G_MIN,
  DENSITE_KCAL_G_MAX,
  SEUIL_APPORTS_MIN_PCT,
} = require('./constantes');

// mc         : entrée "chiens[i]" du JSON Claude (après ajusterRations)
// chien      : ligne Supabase du chien
// ciblesKcal : { [chien_id]: number }
// mois       : 1-12 (optionnel — défaut : mois courant ; pour les tests uniquement)
function verifierMenu(mc, chien, ciblesKcal, mois) {
  const raisons = [];
  const poids   = parseFloat(chien.poids) || 0;
  const cible   = ciblesKcal[chien.id] || ciblesKcal[String(chien.id)];
  const ingsCrus = Array.isArray(mc.ingredients_grammes_crus) ? mc.ingredients_grammes_crus : [];

  // ── 1. ingredients_grammes_crus obligatoires ───────────────────────────────
  if (ingsCrus.length === 0) {
    raisons.push('ingredients_grammes_crus absent ou vide — rations non vérifiables');
  }

  // ── 2. Calories ────────────────────────────────────────────────────────────
  if (ingsCrus.length > 0 && cible) {
    const { kcal, inconnus } = kcalTotale(ingsCrus);
    if (kcal > 0) {
      const ecart = Math.abs(kcal - cible) / cible;
      if (ecart > TOLERANCE_KCAL_PCT) {
        raisons.push(
          `Calories : ${Math.round(kcal)} kcal/jour vs cible ${cible} kcal (écart ${Math.round(ecart * 100)} %)`
        );
      }
    } else {
      raisons.push(`Calories : kcal calculables nulles (ingrédients inconnus : ${inconnus.join(', ')})`);
    }
  }

  // ── 3. CMV ─────────────────────────────────────────────────────────────────
  // Doit figurer dans ingredients_grammes_crus avec une quantité > 0 — batch_special ne suffit pas.
  const hasCMV = ingsCrus.some(
    i => /cmv|compl[eé]ment\s*min[eé]r/i.test(i.name) && (i.qty_g_jour || 0) > 0
  );
  if (!hasCMV) raisons.push('CMV absent de ingredients_grammes_crus');

  // ── 4. Huile ───────────────────────────────────────────────────────────────
  // Idem : doit figurer dans ingredients_grammes_crus avec une quantité > 0.
  const hasHuile = ingsCrus.some(
    i => /huile/i.test(i.name) && (i.qty_g_jour || 0) > 0
  );
  if (!hasHuile) raisons.push('Huile absente de ingredients_grammes_crus');

  // ── 5. Ration par kilo ─────────────────────────────────────────────────────
  if (poids > 0 && ingsCrus.length > 0) {
    const totalGJour = ingsCrus.reduce((s, i) => s + (parseFloat(i.qty_g_jour) || 0), 0);
    if (totalGJour > 0) {
      const ratioGKg = totalGJour / poids;
      if (ratioGKg < RATION_G_PAR_KG_MIN) {
        raisons.push(`Ration trop faible : ${ratioGKg.toFixed(1)} g/kg (min ${RATION_G_PAR_KG_MIN})`);
      }
      if (ratioGKg > RATION_G_PAR_KG_MAX) {
        raisons.push(`Ration trop élevée : ${ratioGKg.toFixed(1)} g/kg (max ${RATION_G_PAR_KG_MAX})`);
      }
    }
  }

  // ── 6. Densité énergétique ─────────────────────────────────────────────────
  if (ingsCrus.length > 0) {
    const { kcal } = kcalTotale(ingsCrus);
    const totalGJour = ingsCrus.reduce((s, i) => s + (parseFloat(i.qty_g_jour) || 0), 0);
    if (totalGJour > 0 && kcal > 0) {
      const densite = kcal / totalGJour;
      if (densite < DENSITE_KCAL_G_MIN) {
        raisons.push(`Densité trop faible : ${densite.toFixed(2)} kcal/g (min ${DENSITE_KCAL_G_MIN})`);
      }
      if (densite > DENSITE_KCAL_G_MAX) {
        raisons.push(`Densité trop élevée : ${densite.toFixed(2)} kcal/g (max ${DENSITE_KCAL_G_MAX})`);
      }
    }
  }

  // ── 7. Apports (protéines, calcium, oméga-3) ──────────────────────────────
  if (Array.isArray(mc.apports) && mc.apports.length > 0) {
    const surveilles = ['Protéines', 'Calcium', 'Oméga-3'];
    for (const nom of surveilles) {
      const apport = mc.apports.find(a => a.nom === nom);
      if (apport && apport.cible > 0) {
        const pct = apport.pct != null
          ? apport.pct
          : Math.round((apport.valeur / apport.cible) * 100);
        if (pct < SEUIL_APPORTS_MIN_PCT) {
          raisons.push(`${nom} : ${pct} % de la cible (min ${SEUIL_APPORTS_MIN_PCT} %)`);
        }
      }
    }
  }

  // ── 8. Allergies & intolérances ────────────────────────────────────────────
  const termesExclus = getTermesExclus(Array.isArray(chien.allergies) ? chien.allergies : []);
  if (termesExclus.length > 0) {
    const textes = [
      ...(mc.recette?.ingredients || []).map(i => i.name || ''),
      mc.batch_special || '',
    ];
    for (const texte of textes) {
      const found = detecterTermeInterdit(texte, termesExclus);
      if (found) {
        raisons.push(`Allergie : "${found}" interdit (trouvé dans "${texte.slice(0, 60)}")`);
      }
    }
  }

  // ── 9. chien_id cohérent ───────────────────────────────────────────────────
  if (mc.chien_id !== chien.id && mc.chien_id !== String(chien.id)) {
    raisons.push(`chien_id mismatch : attendu ${chien.id}, reçu ${mc.chien_id}`);
  }

  // ── 10. Légumes de saison ──────────────────────────────────────────────────
  const moisActuel = mois != null ? mois : (new Date().getMonth() + 1);
  const tousIngredients = [
    ...(mc.recette?.ingredients || []).map(i => i.name || ''),
    ...(Array.isArray(mc.ingredients_grammes_crus) ? mc.ingredients_grammes_crus.map(i => i.name || '') : []),
  ];
  const vuHorsSaison = new Set();
  for (const nom of tousIngredients) {
    if (estInterditAbsolu(nom)) {
      raisons.push(`interdit absolu (allium/toxique) : ${nom}`);
    } else {
      const hs = legumeFraisHorsSaison(nom, moisActuel);
      if (hs && !vuHorsSaison.has(hs)) {
        vuHorsSaison.add(hs);
        raisons.push(`légume hors saison : ${hs}`);
      }
    }
  }

  // ── Helpers locaux ────────────────────────────────────────────────────────
  const race = chien.race || '';

  function _n(s) {
    return (s || '').toLowerCase()
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Noms de tous les ingrédients (recette + ings_crus), dédoublonnés
  const tousNomsIng = [...new Set([
    ...(mc.recette?.ingredients || []).map(i => i.name || ''),
    ...(Array.isArray(mc.ingredients_grammes_crus) ? mc.ingredients_grammes_crus.map(i => i.name || '') : []),
  ])].filter(Boolean);

  // ── 11. Cuivre : aucun foie (Ciqual 2020 — foie bœuf ~14 mg Cu/100 g) ────────
  if (race && matchRace(race, RACES_CUIVRE)) {
    const foieTrouve = tousNomsIng.find(n => /\bfoie\b/i.test(n));
    if (foieTrouve) {
      raisons.push(`Cuivre : foie exclu pour cette race (${foieTrouve})`);
    }
  }

  // ── 12. Oxalate : ni épinards ni betterave ────────────────────────────────────
  if (race && matchRace(race, RACES_OXALATE)) {
    const vuOx = new Set();
    for (const n of tousNomsIng) {
      const nn = _n(n);
      if (nn.includes('epinard') && !vuOx.has('epinard')) {
        vuOx.add('epinard');
        raisons.push(`Oxalate : épinards exclus pour cette race (${n})`);
      }
      if (nn.includes('betterave') && !vuOx.has('betterave')) {
        vuOx.add('betterave');
        raisons.push(`Oxalate : betterave exclue pour cette race (${n})`);
      }
    }
  }

  // ── 13. Gluten : ni blé, ni pâtes, ni avoine ─────────────────────────────────
  if (race && matchRace(race, RACES_GLUTEN)) {
    const vuGl = new Set();
    const MOTS_GLUTEN = [
      { mot: 'ble', label: 'blé' },
      { mot: 'epeautre', label: 'épeautre' },
      { mot: 'pate', label: 'pâtes' },
      { mot: 'nouille', label: 'pâtes/nouilles' },
      { mot: 'avoine', label: 'avoine' },
      { mot: 'farine de', label: 'farine de blé' },
    ];
    for (const n of tousNomsIng) {
      const nn = _n(n);
      for (const { mot, label } of MOTS_GLUTEN) {
        if (nn.includes(mot) && !vuGl.has(mot)) {
          vuGl.add(mot);
          raisons.push(`Gluten : ${label} exclu(e) pour cette race (${n})`);
        }
      }
    }
  }

  // ── 14. Taurine : aucune légumineuse en base de ration ────────────────────────
  if (race && matchRace(race, RACES_COEUR_TAURINE)) {
    const LEGUMINEUSES = ['lentille', 'pois chiche', 'feverole', 'soja', 'tofu', 'lupins'];
    const vuTau = new Set();
    for (const n of tousNomsIng) {
      const nn = _n(n);
      for (const l of LEGUMINEUSES) {
        if (nn.includes(l) && !vuTau.has(l)) {
          vuTau.add(l);
          raisons.push(`Taurine : légumineuse exclue pour cette race (${n})`);
        }
      }
    }
  }

  // ── 15. Oméga-3 requis par les règles actives ─────────────────────────────────
  {
    const dateRef = new Date(2020, moisActuel - 1, 1);
    const reglesActives = reglesPourChien(chien, dateRef);
    if (reglesActives.some(r => r.controle && r.controle.requiert_omega3)) {
      const SOURCES = ['saumon', 'maquereau', 'sardine', 'anchois', 'truite', 'hareng', 'merlan',
        'huile de poisson', 'lin', 'algue'];
      const hasOmega3 = tousNomsIng.some(n => SOURCES.some(s => _n(n).includes(s)));
      if (!hasOmega3) {
        raisons.push("Oméga-3 requis par les règles actives : aucune source trouvée (huile de poisson, d'algues, saumon, lin…)");
      }
    }
  }

  // ── 16. Plantes bloquées si traitement ou maladie en cours ───────────────────
  const traitementActif = !!((chien.traitements || '').trim()) && _n(chien.traitements || '') !== 'aucun';
  const maladieActive   = Array.isArray(chien.maladies) && chien.maladies.length > 0;
  if (traitementActif || maladieActive) {
    const PLANTES = ['curcuma', 'gingembre', 'persil'];
    for (const n of tousNomsIng) {
      const nn = _n(n);
      for (const plante of PLANTES) {
        if (nn.includes(plante)) {
          raisons.push(`Plante interdite (traitement/maladie en cours) : ${n}`);
          break;
        }
      }
    }
  }

  // ── 17. Vocabulaire interdit dans les textes générés ─────────────────────────
  const VOCAB_INTERDIT = [
    'naturopathie',
    'soigner', 'soulager',
    'guerir', 'guerison',
    'prevenir la maladie', 'prevenir sa maladie', 'prevenir son',
    'prevention de la maladie', 'prevention des maladies',
    'hypoallergenique',
    'anti-inflammatoire',
    'regime renal',
    'parfaitement equilibre',
    'complement alimentaire', 'complements alimentaires',
  ];
  const textesLibres = [
    mc.recette?.titre   || '',
    mc.recette?.note    || '',
    mc.recette?.pourquoi || '',
    mc.batch_special    || '',
    ...(Array.isArray(mc.score_bullets) ? mc.score_bullets.map(b => b.text || '') : []),
  ];
  for (const mot of VOCAB_INTERDIT) {
    if (textesLibres.some(t => _n(t).includes(mot))) {
      raisons.push(`Vocabulaire interdit dans les textes générés : "${mot}"`);
      break;
    }
  }

  return { ok: raisons.length === 0, raisons };
}

module.exports = { verifierMenu };
