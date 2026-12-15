'use strict';

// Référentiel des compléments Kyno (V3, validé 14/12/2026).
// Source de vérité : COMPLEMENTS_VALIDES.md.
//
// Statuts :
//   auto   = proposé quand l'indication est remplie et pas de CI bloquante
//   cond   = jamais recommandé ni dosé ; mention "à discuter avec vétérinaire" possible
//            → tous bloqués tant que la matrice d'interactions n'est pas validée vétérinaire
//   retire = jamais cité (liste noire)

// ── Termes racines des compléments retirés ─────────────────────────────────────
// Utilisés par filtrerComplementsRetires() pour le contrôle post-génération.
const RETIRES_RACINES = [
  'glucosamine',
  'chondro',       // couvre chondroïtine / chondroitine / chondro
  'biotine',
  'bourrache',
  'coenzyme q',    // couvre coenzyme Q10, CoQ10
  'coq10',
  'canneberge',
  'cranberry',
  'electrolyt',    // couvre électrolytes
  'antioxydant',   // couvre antioxydants génériques
];

// ── Détection ration ménagère ──────────────────────────────────────────────────
function estRationMenagere(chien) {
  const mode = (chien.mode_alimentaire || chien.modeAlimentaire || '').toLowerCase();
  if (mode.includes('ration') || mode.includes('menager') || mode.includes('ménagère')
      || mode.includes('mixte') || mode.includes('barf') || mode.includes('raw')
      || mode.includes('cru') || mode.includes('complet maison')) {
    return true;
  }
  const alim = Array.isArray(chien.alimentation_actuelle) ? chien.alimentation_actuelle
    : (Array.isArray(chien.alimentation) ? chien.alimentation : []);
  return alim.some(a => typeof a === 'string' &&
    (a.includes('maison') || a.includes('ménager') || a.includes('menager')
     || a.includes('ration') || a.includes('barf') || a.includes('raw') || a.includes('cru')));
}

// ── Sélection serveur des compléments autorisés ────────────────────────────────
// chien : objet profil (quiz ou Supabase chien)
// Retourne { auto, condMentions }
// - auto          : compléments à proposer (indication remplie, pas de CI bloquante)
// - condMentions  : toujours [] — bloqués jusqu'à validation de la matrice
function choisirComplements(chien) {
  const auto = [];
  const condMentions = [];

  const allergies = (Array.isArray(chien.allergies) ? chien.allergies : [])
    .map(a => String(a).toLowerCase());
  const traitements = String(chien.traitements || '').toLowerCase();
  const maladies = (Array.isArray(chien.maladies) ? chien.maladies
    : (Array.isArray(chien.maladiesDiagnostiquees) ? chien.maladiesDiagnostiquees : []))
    .map(m => String(m).toLowerCase());
  const sensibilites = (Array.isArray(chien.sensibilites) ? chien.sensibilites : [])
    .map(s => String(s).toLowerCase());
  const digestion = String(chien.digestion || '').toLowerCase();

  const traitActif = traitements.length > 0 && traitements !== 'aucun';

  const allergiePoisson = allergies.some(a =>
    a.includes('poisson') || a.includes('saumon') || a.includes('thon') ||
    a.includes('sardine') || a.includes('cabillaud') || a.includes('hareng')
  );

  const hasAnticoagulants = traitActif && (
    traitements.includes('anticoag') || traitements.includes('heparin') ||
    traitements.includes('warfarin') || traitements.includes('clopidogrel') ||
    traitements.includes('apixaban') || traitements.includes('rivaro')
  );
  const hasAINS = traitActif && (
    traitements.includes('ains') || traitements.includes('meloxicam') ||
    traitements.includes('carprofene') || traitements.includes('carprofène') ||
    traitements.includes('previcox') || traitements.includes('metacam')
  );
  const hasChirurgie = traitements.includes('chirurg') || traitements.includes('operat');
  const hasPancreas = maladies.some(m => m.includes('pancr'));
  const hasRenalHepat = maladies.some(m =>
    m.includes('renal') || m.includes('rein') || m.includes('hepat') || m.includes('foie')
  );
  const hasCoagul = maladies.some(m => m.includes('coagul'));

  const rationMenagere = estRationMenagere(chien);

  // ── 1. CMV ──────────────────────────────────────────────────────────────────
  if (rationMenagere) {
    if (!hasRenalHepat) {
      auto.push({
        id: 'cmv',
        label: "CMV — Vit'i5 (Laboratoire A.N.E)",
        formulation: "Un CMV adapté est nécessaire pour couvrir les besoins de la ration maison. Produit retenu : Vit'i5. Dans le rapport, écris : \"Kyno indique dans chaque menu la quantité de Vit'i5 adaptée à sa ration, selon la notice du fabricant.\" Ne donne pas de dose chiffrée dans le rapport.",
      });
    } else {
      auto.push({
        id: 'cmv',
        label: "CMV — produit spécifique à valider avec le vétérinaire",
        formulation: "Un CMV adapté aux pathologies rénales ou hépatiques est nécessaire pour couvrir les besoins de la ration maison. Produit et dose à choisir avec le vétérinaire. Kyno n'indique pas de dose dans ce contexte.",
      });
    }
  }

  // ── 2. Huile de poisson (EPA/DHA) ou 3. Huile de microalgues ───────────────
  if (rationMenagere) {
    if (!allergiePoisson) {
      const ciPoisson = hasAnticoagulants || hasAINS || hasPancreas || hasCoagul || hasChirurgie;
      if (!ciPoisson) {
        auto.push({
          id: 'huile-poisson',
          label: 'Huile de poisson (EPA/DHA)',
          formulation: 'Apporte les oméga-3 marins (EPA/DHA) dont sa ration manque. Privilégier huile de saumon ou de sardine. Dosage : selon la notice de ton produit.',
        });
      }
      // Si CI → mentionner uniquement "avis vétérinaire" mais pas en auto (cond bloqué)
    } else {
      // Allergie poisson → huile de microalgues
      auto.push({
        id: 'huile-algues',
        label: 'Huile de microalgues (DHA/EPA)',
        formulation: 'Alternative d\'origine algale aux oméga-3 de poisson. Choisir un produit garanti sans protéines de poisson. Dosage : selon la notice de ton produit.',
      });
    }
  }

  // ── 4. Psyllium ─────────────────────────────────────────────────────────────
  const aDigestif = digestion.includes('molle') || digestion.includes('diarr') || digestion.includes('constip')
    || sensibilites.some(s => s.includes('digestif') || s.includes('digestion') || s.includes('selles'));
  if (aDigestif) {
    const ciPsyllium = maladies.some(m => m.includes('obstruct'));
    if (!ciPsyllium) {
      auto.push({
        id: 'psyllium',
        label: 'Psyllium',
        formulation: 'Peut contribuer à réguler le transit. Dosage : selon la notice de ton produit.',
      });
    }
  }

  return { auto, condMentions };
}

// ── Filtre post-génération (rapport Markdown) ──────────────────────────────────
// Retire les phrases mentionnant des compléments "retirés" du référentiel.
// Ne retire PAS les phrases qui contiennent une négation ("pas de glucosamine").
function filtrerComplementsRetires(texte) {
  if (!texte || typeof texte !== 'string') return texte;

  let result = texte;
  let modifie = false;

  for (const racine of RETIRES_RACINES) {
    // Phrase = suite de caractères non-terminaux jusqu'à ". " ou fin de paragraphe
    const escaped = racine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(
      `[^.\\n]*\\b${escaped}[^.\\n]*\\.?\\s*`,
      'gi'
    );
    result = result.replace(re, (match) => {
      const neg = /\b(pas|jamais|ni|aucun|sans|exclu|exclu[eé]|retiré|retiree|interdit)\b/i.test(match);
      if (neg) return match;
      modifie = true;
      console.warn(`[complements] retiré "${racine}" du texte généré`);
      return '';
    });
  }

  if (modifie) {
    result = result.replace(/\n{3,}/g, '\n\n').trim();
  }

  return result;
}

// ── Filtre post-génération (menu JSON) ────────────────────────────────────────
// Retire les ingrédients correspondant à des compléments retirés d'un objet chien JSON.
function filtrerIngredientRetire(nom) {
  if (!nom || typeof nom !== 'string') return false;
  const n = nom.toLowerCase();
  return RETIRES_RACINES.some(r => n.includes(r));
}

function filtrerMenuComplements(menuData) {
  if (!menuData || !Array.isArray(menuData.chiens)) return menuData;

  menuData.chiens.forEach(chien => {
    if (chien.recette && Array.isArray(chien.recette.ingredients)) {
      const avant = chien.recette.ingredients.length;
      chien.recette.ingredients = chien.recette.ingredients.filter(
        ing => !filtrerIngredientRetire(ing.name)
      );
      if (chien.recette.ingredients.length < avant) {
        console.warn(`[complements] ingrédient(s) retiré(s) du menu (recette) pour chien_id ${chien.chien_id}`);
      }
    }
    if (Array.isArray(chien.ingredients_grammes_crus)) {
      const avant = chien.ingredients_grammes_crus.length;
      chien.ingredients_grammes_crus = chien.ingredients_grammes_crus.filter(
        ing => !filtrerIngredientRetire(ing.name)
      );
      if (chien.ingredients_grammes_crus.length < avant) {
        console.warn(`[complements] ingrédient(s) retiré(s) du menu (IG) pour chien_id ${chien.chien_id}`);
      }
    }
  });

  return menuData;
}

// ── Injection dans le prompt ───────────────────────────────────────────────────
// Construit la section COMPLÉMENTS à injecter dans les prompts (rapport, menus, chat).
function complementsPromptSection(choisis) {
  const { auto } = choisis;

  const retiresList = 'glucosamine, chondroïtine, biotine, bourrache, électrolytes (hors prescription vétérinaire), antioxydants génériques, coenzyme Q10, canneberge, cranberry.';

  if (auto.length === 0) {
    return `## COMPLÉMENTS
Aucun complément n'est indiqué pour ce profil. Kyno peut dire clairement : "ton chien n'a besoin d'aucun complément."
Ne recommande aucun complément non listé ici.
Compléments interdits (ne jamais citer) : ${retiresList}
Dosage : toujours "selon la notice de ton produit" — jamais de dose chiffrée. Jamais "calculé par Kyno".`;
  }

  const listeAuto = auto.map(c => `- **${c.label}** : ${c.formulation}`).join('\n');

  return `## COMPLÉMENTS AUTORISÉS POUR CE PROFIL
Cite UNIQUEMENT les compléments de cette liste — aucun autre n'est autorisé.
Dosage : toujours "selon la notice de ton produit" — jamais de dose chiffrée. Jamais "calculé par Kyno".
Les compléments "à discuter avec ton vétérinaire" (statut cond) ne figurent pas ici : ne les cite pas.
Compléments interdits (ne jamais citer) : ${retiresList}

${listeAuto}`;
}

module.exports = {
  choisirComplements,
  filtrerComplementsRetires,
  filtrerMenuComplements,
  complementsPromptSection,
  RETIRES_RACINES,
};
