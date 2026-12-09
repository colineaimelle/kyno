// api/_lib/saisons.js
// Calendrier saisonnier des légumes frais autorisés (France métropolitaine).
// Source : BRIEF_CORRECTIFS_DECEMBRE.md — à n'ajuster que manuellement.

// Toute la famille des alliums est interdite (toxique pour les chiens).
// Ces aliments ne peuvent jamais apparaître dans aucune liste.
const INTERDITS_ABSOLUS = [
  'oignon', 'ail', 'poireau', 'echalote', 'echalotte', 'ciboulette',
  'raisin', 'avocat',
];

// Produits de conservation toujours autorisés (féculents / céréales)
const TOUJOURS_AUTORISES = [
  'patate douce', 'pomme de terre', 'riz', 'flocons d\'avoine', 'quinoa', 'pates',
];

const CALENDRIER = {
   1: ['carotte', 'courge butternut', 'potimarron', 'panais', 'celeri-rave', 'brocoli', 'chou-fleur', 'epinards', 'betterave', 'topinambour'],
   2: ['carotte', 'courge butternut', 'potimarron', 'panais', 'celeri-rave', 'brocoli', 'chou-fleur', 'epinards', 'betterave', 'topinambour'],
   3: ['carotte', 'panais', 'celeri-rave', 'brocoli', 'chou-fleur', 'epinards', 'betterave', 'topinambour', 'blette'],
   4: ['carotte', 'epinards', 'blette', 'chou-fleur', 'petits pois', 'asperge'],
   5: ['carotte', 'epinards', 'blette', 'petits pois', 'asperge', 'courgette'],
   6: ['carotte', 'courgette', 'haricot vert', 'petits pois', 'blette', 'concombre'],
   7: ['carotte', 'courgette', 'haricot vert', 'blette', 'concombre', 'brocoli'],
   8: ['carotte', 'courgette', 'haricot vert', 'blette', 'concombre', 'brocoli'],
   9: ['carotte', 'courgette', 'haricot vert', 'brocoli', 'blette', 'epinards', 'courge butternut', 'potimarron'],
  10: ['carotte', 'courge butternut', 'potimarron', 'brocoli', 'chou-fleur', 'epinards', 'blette', 'panais', 'celeri-rave', 'betterave'],
  11: ['carotte', 'courge butternut', 'potimarron', 'panais', 'celeri-rave', 'brocoli', 'chou-fleur', 'epinards', 'betterave', 'topinambour'],
  12: ['carotte', 'courge butternut', 'potimarron', 'panais', 'celeri-rave', 'brocoli', 'chou-fleur', 'epinards', 'betterave', 'topinambour'],
};

// Noms tels qu'affichés dans les menus (pour le prompt et la vérification)
const CALENDRIER_AFFICHAGE = {
   1: ['carotte', 'courge butternut', 'potimarron', 'panais', 'céleri-rave', 'brocoli', 'chou-fleur', 'épinards', 'betterave', 'topinambour'],
   2: ['carotte', 'courge butternut', 'potimarron', 'panais', 'céleri-rave', 'brocoli', 'chou-fleur', 'épinards', 'betterave', 'topinambour'],
   3: ['carotte', 'panais', 'céleri-rave', 'brocoli', 'chou-fleur', 'épinards', 'betterave', 'topinambour', 'blette'],
   4: ['carotte', 'épinards', 'blette', 'chou-fleur', 'petits pois', 'asperge'],
   5: ['carotte', 'épinards', 'blette', 'petits pois', 'asperge', 'courgette'],
   6: ['carotte', 'courgette', 'haricot vert', 'petits pois', 'blette', 'concombre'],
   7: ['carotte', 'courgette', 'haricot vert', 'blette', 'concombre', 'brocoli'],
   8: ['carotte', 'courgette', 'haricot vert', 'blette', 'concombre', 'brocoli'],
   9: ['carotte', 'courgette', 'haricot vert', 'brocoli', 'blette', 'épinards', 'courge butternut', 'potimarron'],
  10: ['carotte', 'courge butternut', 'potimarron', 'brocoli', 'chou-fleur', 'épinards', 'blette', 'panais', 'céleri-rave', 'betterave'],
  11: ['carotte', 'courge butternut', 'potimarron', 'panais', 'céleri-rave', 'brocoli', 'chou-fleur', 'épinards', 'betterave', 'topinambour'],
  12: ['carotte', 'courge butternut', 'potimarron', 'panais', 'céleri-rave', 'brocoli', 'chou-fleur', 'épinards', 'betterave', 'topinambour'],
};

const TOUJOURS_AUTORISES_AFFICHAGE = [
  'patate douce', 'pomme de terre (cuite)', 'riz', 'flocons d\'avoine', 'quinoa', 'pâtes',
];

// Normalise un nom d'ingrédient pour la comparaison (minuscules, sans accents)
function _norm(s) {
  return (s || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Retourne les légumes frais autorisés pour un mois donné (1-12), normalisés
function legumesDuMois(mois) {
  return (CALENDRIER[mois] || []).slice();
}

// Retourne les légumes frais autorisés (affichage) pour le mois courant (ou un mois donné)
function legumesDuMoisAffichage(mois) {
  const m = mois != null ? mois : (new Date().getMonth() + 1);
  return (CALENDRIER_AFFICHAGE[m] || []).slice();
}

// Retourne true si le légume est un interdit absolu
function estInterditAbsolu(nomIngredient) {
  const n = _norm(nomIngredient);
  return INTERDITS_ABSOLUS.some(interdit => n.includes(interdit));
}

// Retourne le légume hors saison s'il y en a un, null sinon.
// nomIngredient : nom brut d'un ingrédient (recette ou ingredients_grammes_crus)
// mois : 1-12 (par défaut mois courant)
function legumeFraisHorsSaison(nomIngredient, mois) {
  const m = mois != null ? mois : (new Date().getMonth() + 1);
  const n = _norm(nomIngredient);

  // Les féculents/toujours autorisés ne sont jamais hors saison
  if (TOUJOURS_AUTORISES.some(t => n.includes(t))) return null;

  // Si l'ingrédient ne ressemble pas à un légume frais, on ignore
  // (viandes, huiles, CMV, céréales brutes, etc.)
  const MOT_LEGUME = ['carotte', 'courge', 'potimarron', 'courgette', 'brocoli', 'epinard',
    'betterave', 'panais', 'celeri', 'chou', 'blette', 'haricot', 'concombre',
    'petits pois', 'asperge', 'topinambour'];
  const ressembleLegume = MOT_LEGUME.some(m => n.includes(m));
  if (!ressembleLegume) return null;

  // Vérifie si ce légume est dans la liste du mois
  const autorises = CALENDRIER[m] || [];
  const dansListe = autorises.some(a => n.includes(a) || a.includes(n));
  if (!dansListe) return nomIngredient;
  return null;
}

module.exports = {
  legumesDuMois,
  legumesDuMoisAffichage,
  TOUJOURS_AUTORISES_AFFICHAGE,
  INTERDITS_ABSOLUS,
  estInterditAbsolu,
  legumeFraisHorsSaison,
};
