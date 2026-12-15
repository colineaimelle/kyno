'use strict';

const { lireObjectifs } = require('./objectifs');

// ── Utilitaires de normalisation ───────────────────────────────────────────────

function normaliser(s) {
  return (s || '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normaliserRace(s) {
  return normaliser(s).replace(/-/g, ' ');
}

// Renvoie true si raceChien correspond à l'une des races de la liste.
// Bidirectionnel et tolérant : "golden" ↔ "golden retriever", "berger-allemand" ↔ "berger allemand".
function matchRace(raceChien, races) {
  if (!raceChien) return false;
  const r = normaliserRace(raceChien);
  for (const race of races) {
    const rn = normaliserRace(race);
    if (r === rn) return true;
    if (rn.includes(r) && r.length >= 5) return true;
    if (r.includes(rn) && rn.length >= 5) return true;
  }
  return false;
}

// Variante pour races_reconnues (tableau de noms canoniques du référentiel).
// Utilise matchRace sur chaque nom canonique — exact après normalisation.
// Liste vide → false (aucune règle de race, évite les faux positifs des familles).
function matchRacesReconnues(racesReconnues, races) {
  if (!Array.isArray(racesReconnues) || racesReconnues.length === 0) return false;
  return racesReconnues.some(r => matchRace(r, races));
}

// ── Helpers état du chien ──────────────────────────────────────────────────────

function ageEnAns(ageNorm) {
  if (ageNorm.includes('moins de 6 mois')) return 0;
  if (ageNorm.includes('6 mois'))          return 0.5;
  if (ageNorm.includes('1 a 3'))           return 2;
  if (ageNorm.includes('3 a 7'))           return 5;
  if (ageNorm.includes('7 a 10'))          return 8.5;
  if (ageNorm.includes('plus de 10'))      return 11;
  const m = ageNorm.match(/(\d+)/);
  return m ? parseInt(m[1]) : 5;
}

function seuilSenior(poidsRef) {
  if (poidsRef < 10)  return 10;
  if (poidsRef <= 25) return 8;
  return 7;
}

function estSenior(chien) {
  const age = normaliser(chien.age || '');
  const poids = parseFloat(chien.poids) || 0;
  if (!age || !poids) return false;
  return ageEnAns(age) >= seuilSenior(poids);
}

function estChiot(chien) {
  const age = normaliser(chien.age || '');
  if (!age) return false;
  return ageEnAns(age) < 1;
}

function aTraitement(chien) {
  const t = normaliser(chien.traitements || '');
  return t.length > 0 && t !== 'aucun';
}

function aMaladie(chien) {
  const m = Array.isArray(chien.maladies) ? chien.maladies : [];
  return m.length > 0;
}

function estGestante(chien) {
  const sexe = normaliser(chien.sexe || '');
  if (!sexe.includes('femelle')) return false;
  const textes = [
    ...(Array.isArray(chien.maladies) ? chien.maladies : []),
    chien.traitements || '',
    ...(Array.isArray(chien.observations) ? chien.observations.map(o => o.texte || '') : []),
  ].map(normaliser).join(' ');
  return textes.includes('gestat');
}

function plantesBloquees(chien) {
  return aTraitement(chien) || aMaladie(chien) || estGestante(chien);
}

// ── Saison depuis un mois (1-12) ───────────────────────────────────────────────

function saisonDuMois(mois) {
  if (mois >= 3 && mois <= 5) return 'printemps';
  if (mois >= 6 && mois <= 8) return 'ete';
  if (mois >= 9 && mois <= 11) return 'automne';
  return 'hiver';
}

// ── Listes de races normalisées ────────────────────────────────────────────────

const RACES_ARTICULATIONS = [
  'berger allemand', 'berger belge', 'labrador', 'golden retriever',
  'bouvier bernois', 'terre neuve', 'saint bernard', 'dogue allemand',
  'dogue de bordeaux', 'rottweiler', 'cane corso', 'montagne des pyrenees',
  'leonberg', 'mastiff', 'epagneul breton', 'setter', 'braque allemand',
  'braque', 'berger australien', 'border collie',
];

const RACES_DOS = [
  'teckel', 'basset hound', 'corgi', 'bouledogue francais',
  'beagle', 'shih tzu', 'pekinois', 'cocker',
];

const RACES_COEUR_TAURINE = [
  'dobermann', 'boxer', 'dogue allemand', 'terre neuve',
  'golden retriever', 'cocker americain', 'levrier irlandais', 'saint bernard',
];

const RACES_COEUR_MITRALE = [
  'cavalier king charles', 'caniche nain', 'caniche toy', 'caniche',
  'chihuahua', 'yorkshire', 'teckel', 'bichon',
];

const RACES_CUIVRE = [
  'bedlington terrier', 'bedlington', 'westie', 'west highland white terrier',
  'skye terrier', 'dobermann', 'labrador', 'dalmatien',
];

const RACES_URATE = [
  'dalmatien', 'bouledogue anglais', 'terrier noir russe',
];

const RACES_OXALATE = [
  'schnauzer nain', 'lhassa apso', 'lhasa apso', 'yorkshire',
  'bichon frise', 'shih tzu', 'caniche nain',
];

const RACES_CYSTINE = [
  'terre neuve', 'teckel', 'bouledogue anglais', 'basset hound',
];

const RACES_PANCREAS = [
  'schnauzer nain', 'schnauzer', 'yorkshire', 'cocker',
  'berger des shetland', 'shetland sheepdog', 'shelti', 'caniche',
];

const RACES_EMBONPOINT = [
  'labrador', 'golden retriever', 'beagle', 'carlin', 'pug',
  'teckel', 'basset hound', 'cavalier king charles', 'cocker anglais',
  'cocker', 'bouledogue anglais', 'rottweiler',
];

const RACES_TORSION = [
  'dogue allemand', 'berger allemand', 'setter', 'saint bernard',
  'braque', 'dobermann', 'weimaraner', 'terre neuve',
  'bouvier bernois', 'akita', 'levrier', 'greyhound', 'whippet',
];

const RACES_DIGESTION_SENSIBLE = [
  'berger allemand', 'boxer', 'yorkshire', 'shar pei',
];

const RACES_GLUTEN = [
  'setter irlandais', 'border terrier',
];

const RACES_PEAU_ATOPIE = [
  'westie', 'west highland white terrier', 'bouledogue francais',
  'labrador', 'golden retriever', 'shar pei', 'boxer',
  'berger allemand', 'carlin', 'pug',
];

const RACES_ZINC = [
  'husky siberien', 'husky', 'malamute', 'samoyede',
];

const RACES_DIABETE = [
  'samoyede', 'schnauzer nain', 'schnauzer', 'caniche', 'bichon', 'cairn terrier',
];

const RACES_THYROIDE = [
  'golden retriever', 'labrador', 'dobermann', 'setter', 'cocker', 'boxer',
];

const RACES_HYPOGLYCEMIE = [
  'chihuahua', 'yorkshire', 'caniche toy', 'spitz nain',
  'bichon maltais', 'bichon', 'pinscher nain', 'pinscher',
];

const RACES_NEZ_COURT = [
  'bouledogue francais', 'bouledogue anglais', 'carlin', 'pug',
  'boxer', 'shih tzu', 'pekinois', 'boston terrier', 'cavalier king charles',
];

const RACES_LEVRIERS = [
  'greyhound', 'whippet', 'galgo', 'saluki', 'levrier afghan', 'levrier',
];

const RACES_NORDIQUES = [
  'husky', 'husky siberien', 'malamute', 'samoyede', 'akita', 'shiba inu',
];

// ── Tableau des règles ─────────────────────────────────────────────────────────
// Chaque règle : id, declencheur, consigneMenu, conseilProprietaire, preuve, controle

const REGLES = [

  // ── Saisons ────────────────────────────────────────────────────────────────

  {
    id: 'saison-printemps',
    declencheur: { type: 'saison', saison: 'printemps' },
    consigneMenu: "Oméga-3 renforcés (huile de poisson ou d'algues), sources de zinc (bœuf, œuf), œuf cuit (biotine) — mue",
    conseilProprietaire: null,
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'saison-ete',
    declencheur: { type: 'saison', saison: 'ete' },
    consigneMenu: 'Légumes riches en eau, protéines maigres',
    conseilProprietaire: 'Repas aux heures fraîches ; ration à revoir si ton chien bouge moins par la chaleur',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'saison-automne',
    declencheur: { type: 'saison', saison: 'automne' },
    consigneMenu: 'Courges et carottes, oméga-3, fibres douces (courge cuite) — seconde mue',
    conseilProprietaire: null,
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'saison-hiver',
    declencheur: { type: 'saison', saison: 'hiver' },
    // Ne s'applique qu'aux chiens actifs/très actifs ou vivant en extérieur.
    // La hausse de 10 % est calculée dans besoinKcalJour (controle.hiver_boost_kcal).
    consigneMenu: "+10 % d'énergie calculé sur la cible kcal — apport via les lipides. Servir tiède.",
    conseilProprietaire: 'Servir tiède, jamais chaud',
    preuve: 'etabli',
    controle: { hiver_boost_kcal: true },
  },

  // ── Comportements ──────────────────────────────────────────────────────────

  {
    id: 'comportement-anxieux',
    declencheur: { type: 'comportement', motsCles: ['anxieux', 'stresse', 'stress'] },
    consigneMenu: 'Protéines riches en tryptophane (dinde, œuf) + féculent (riz, avoine) ; pas de sucres rapides',
    conseilProprietaire: 'Repas à heures fixes, endroit calme',
    preuve: 'plausible',
    controle: null,
  },
  {
    id: 'comportement-glouton',
    declencheur: { type: 'comportement', motsCles: ['glouton'] },
    consigneMenu: 'Plus de légumes riches en fibres pour le volume, à calories égales',
    conseilProprietaire: 'Gamelle anti-glouton, 2 repas minimum',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'comportement-difficile',
    declencheur: { type: 'comportement', motsCles: ['difficile', 'chipoteur', 'chipoter'] },
    consigneMenu: 'Protéines plus appétentes (bœuf, agneau), plat servi tiède',
    conseilProprietaire: "Ne pas changer de recette à chaque refus, pas d'extras",
    preuve: 'plausible',
    controle: null,
  },
  {
    id: 'comportement-hyperactif',
    declencheur: { type: 'comportement', motsCles: ['excite', 'hyperactif', 'tres excite'] },
    consigneMenu: "Glucides complexes plutôt que rapides, régularité",
    conseilProprietaire: "Activité avant le repas plutôt qu'après",
    preuve: 'plausible',
    controle: null,
  },
  {
    id: 'comportement-pica',
    declencheur: { type: 'comportement', motsCles: ['pica'] },
    consigneMenu: 'Aucun ajustement alimentaire pour le pica',
    conseilProprietaire: 'Consulte le vétérinaire',
    preuve: 'etabli',
    controle: null,
  },

  // ── Races ──────────────────────────────────────────────────────────────────

  {
    id: 'race-articulations',
    declencheur: { type: 'race', races: RACES_ARTICULATIONS },
    consigneMenu: "Oméga-3 EPA/DHA systématiques, poids au plus près du poids de forme, curcuma possible chez l'adulte",
    conseilProprietaire: 'Pas de sauts ni escaliers répétés chez le jeune',
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'race-dos',
    declencheur: { type: 'race', races: RACES_DOS },
    consigneMenu: 'Poids strict, aucune prise de poids tolérée',
    conseilProprietaire: 'Limiter sauts et escaliers',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-coeur-taurine',
    declencheur: { type: 'race', races: RACES_COEUR_TAURINE },
    consigneMenu: "Viandes riches en taurine (cœur de bœuf, viande rouge), aucune ration à base de légumineuses",
    conseilProprietaire: 'Bilan cardiaque régulier',
    preuve: 'etabli',
    controle: { type: 'taurine', interdire_legumineuses: true },
  },
  {
    id: 'race-coeur-mitrale',
    declencheur: { type: 'race', races: RACES_COEUR_MITRALE },
    consigneMenu: 'Sel limité (pas de bouillon salé ni charcuterie), oméga-3, poids maîtrisé',
    conseilProprietaire: 'Bilan cardiaque régulier',
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'race-cuivre',
    declencheur: { type: 'race', races: RACES_CUIVRE },
    // Ciqual 2020 : foie de bœuf ~14 mg Cu/100 g ; rognon ~0,4 mg ; cœur ~0,3 mg.
    // Seul le foie dépasse significativement le seuil pour les races sensibles.
    consigneMenu: "Aucun foie quelle que soit l'espèce (bœuf, veau, agneau, volaille, porc) — teneur en cuivre élevée. Cœur et rognons autorisés.",
    conseilProprietaire: "Bilan hépatique si fatigue ou perte d'appétit",
    preuve: 'etabli',
    controle: { type: 'cuivre', interdire_foie: true },
  },
  {
    id: 'race-urate',
    declencheur: { type: 'race', races: RACES_URATE },
    consigneMenu: 'Abats, sardines, anchois limités ; œuf et laitages privilégiés ; ration bien hydratée',
    conseilProprietaire: 'Eau fraîche à volonté',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-oxalate',
    declencheur: { type: 'race', races: RACES_OXALATE },
    consigneMenu: 'Épinards et betterave exclus, ration bien hydratée',
    conseilProprietaire: 'Eau fraîche à volonté',
    preuve: 'etabli',
    controle: { type: 'oxalate', interdire: ['epinards', 'epinard', 'betterave'] },
  },
  {
    id: 'race-cystine',
    declencheur: { type: 'race', races: RACES_CYSTINE },
    consigneMenu: 'Protéines sans excès, ration bien hydratée',
    conseilProprietaire: 'Suivi urinaire',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-pancreas',
    declencheur: { type: 'race', races: RACES_PANCREAS },
    consigneMenu: 'Viandes maigres, huile au minimum nécessaire',
    conseilProprietaire: 'Aucun reste de table gras',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-embonpoint',
    declencheur: { type: 'race', races: RACES_EMBONPOINT },
    consigneMenu: 'Fibres pour la satiété, surveillance du poids',
    conseilProprietaire: 'Friandises comptées dans la ration',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-torsion',
    declencheur: { type: 'race', races: RACES_TORSION },
    consigneMenu: 'Toujours 2 repas minimum',
    conseilProprietaire: "Pas d'effort 1 h avant et après le repas",
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-digestion-sensible',
    declencheur: { type: 'race', races: RACES_DIGESTION_SENSIBLE },
    consigneMenu: 'Protéine unique très digeste, transitions lentes, peu de gras pour le yorkshire',
    conseilProprietaire: 'Vétérinaire si diarrhée chronique',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-gluten',
    declencheur: { type: 'race', races: RACES_GLUTEN },
    consigneMenu: 'Ni blé, ni pâtes, ni avoine ; riz, pomme de terre ou quinoa',
    conseilProprietaire: 'Lire les étiquettes des friandises',
    preuve: 'etabli',
    controle: { type: 'gluten', interdire: ['ble', 'farine', 'pates', 'avoine', 'flocons d avoine'] },
  },
  {
    id: 'race-peau-atopie',
    declencheur: { type: 'race', races: RACES_PEAU_ATOPIE },
    consigneMenu: 'Oméga-3 renforcés, protéine unique, zinc',
    conseilProprietaire: 'Vétérinaire si démangeaisons persistantes',
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'race-zinc',
    declencheur: { type: 'race', races: RACES_ZINC },
    consigneMenu: "Sources de zinc à chaque menu (bœuf, œuf), pas de céréales en excès",
    conseilProprietaire: "Vétérinaire si croûtes autour des yeux et de la truffe",
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-diabete',
    declencheur: { type: 'race', races: RACES_DIABETE },
    consigneMenu: 'Glucides complexes, fibres, aucun sucre ajouté',
    conseilProprietaire: 'Vétérinaire si le chien boit et urine beaucoup',
    preuve: 'plausible',
    controle: null,
  },
  {
    id: 'race-thyroide',
    declencheur: { type: 'race', races: RACES_THYROIDE },
    consigneMenu: 'Poids surveillé de près',
    conseilProprietaire: 'Vétérinaire si prise de poids sans raison',
    preuve: 'plausible',
    controle: null,
  },
  {
    id: 'race-hypoglycemie',
    declencheur: { type: 'race', races: RACES_HYPOGLYCEMIE },
    consigneMenu: 'Chiots et adultes < 3 kg : 3 repas/jour minimum',
    conseilProprietaire: 'Miel en cas de malaise + vétérinaire',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-nez-court',
    declencheur: { type: 'race', races: RACES_NEZ_COURT },
    consigneMenu: 'Poids strict, morceaux faciles à attraper',
    conseilProprietaire: 'Gamelle peu profonde, repas au calme',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-levriers',
    declencheur: { type: 'race', races: RACES_LEVRIERS },
    consigneMenu: "Poids de forme bas à respecter ; hiver +10 % s'ils sortent beaucoup",
    conseilProprietaire: "Manteau l'hiver",
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'race-nordiques',
    declencheur: { type: 'race', races: RACES_NORDIQUES },
    consigneMenu: 'Besoins souvent plus bas : ajuster à la pesée',
    conseilProprietaire: 'Pesée régulière',
    preuve: 'etabli',
    controle: null,
  },

  // ── Âge ────────────────────────────────────────────────────────────────────

  {
    id: 'age-senior',
    declencheur: { type: 'age', valeur: 'senior' },
    consigneMenu: "-10 % kcal (déjà dans le calcul), protéines de qualité maintenues, oméga-3",
    conseilProprietaire: 'Pesée plus fréquente',
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },

  // ── Soucis ─────────────────────────────────────────────────────────────────

  {
    id: 'souci-selles-molles',
    declencheur: { type: 'souci', termes: ['selles molles', 'diarrhee', 'diarrhée'] },
    consigneMenu: 'Protéine unique, courge ou carotte cuites, riz ; aucun nouvel ingrédient cette semaine',
    conseilProprietaire: 'Vétérinaire si les selles sont anormales depuis plus de 48 h',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'souci-constipation',
    declencheur: { type: 'souci', termes: ['constipation', 'constipe'] },
    consigneMenu: "Plus de fibres (selon saison), plus d'eau dans la ration",
    conseilProprietaire: 'Vétérinaire si persiste plus de 48 h',
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'souci-pelage-terne',
    declencheur: { type: 'souci', termes: ['pelage terne', 'poils ternes', 'chute de poils'] },
    consigneMenu: 'Oméga-3 et zinc renforcés',
    conseilProprietaire: 'Vérifier aussi les parasites',
    preuve: 'plausible',
    controle: { requiert_omega3: true },
  },
  {
    id: 'souci-demangeaisons',
    declencheur: { type: 'souci', termes: ['demangeaison', 'peau irritee', 'gratte'] },
    consigneMenu: 'Protéine unique et nouvelle, oméga-3',
    conseilProprietaire: 'Vétérinaire si les démangeaisons persistent',
    preuve: 'etabli',
    controle: { requiert_omega3: true },
  },
  {
    id: 'souci-otites',
    declencheur: { type: 'souci', termes: ['otite'] },
    consigneMenu: 'Protéine unique, oméga-3',
    conseilProprietaire: 'Vétérinaire',
    preuve: 'plausible',
    controle: { requiert_omega3: true },
  },
  {
    id: 'souci-vomissements',
    declencheur: { type: 'souci', termes: ['vomissement', 'vomit'] },
    consigneMenu: 'Aucun ajustement alimentaire pour les vomissements',
    conseilProprietaire: "Vétérinaire, surtout s'ils se répètent",
    preuve: 'etabli',
    controle: null,
  },

  // ── Plantes ────────────────────────────────────────────────────────────────

  {
    id: 'plante-curcuma',
    declencheur: { type: 'plante', condition: 'adulte-toujours' },
    consigneMenu: "Curcuma possible en ingrédient culinaire : pincée, quelques fois par semaine, sans poivre noir, sans allégation articulaire",
    conseilProprietaire: "Une touche de curcuma dans la recette, sans poivre noir.",
    preuve: 'culinaire',
    controle: { type: 'plante', contre_indications: ['anticoagulants', 'calculs biliaires', 'chirurgie'] },
  },
  {
    id: 'plante-gingembre',
    declencheur: { type: 'plante', condition: 'adulte-toujours' },
    consigneMenu: "Gingembre possible en ingrédient culinaire : petite quantité, quelques fois par semaine en rotation, sans allégation de santé",
    conseilProprietaire: null,
    preuve: 'culinaire',
    controle: { type: 'plante', contre_indications: ['anticoagulants'] },
  },
  {
    id: 'plante-gingembre-nausees',
    declencheur: { type: 'plante', condition: 'nausees-transport' },
    consigneMenu: null,
    conseilProprietaire: "Pour les nausées ou le mal des transports récurrents, parles-en à ton vétérinaire.",
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'plante-persil',
    declencheur: { type: 'plante', condition: 'haleine' },
    consigneMenu: null,
    conseilProprietaire: "Une mauvaise haleine peut cacher un problème dentaire : parles-en à ton vétérinaire.",
    preuve: 'etabli',
    controle: null,
  },
  {
    id: 'plante-huile-algues',
    declencheur: { type: 'plante', condition: 'allergie-poisson' },
    consigneMenu: "Huile d'algues (oméga-3) à privilégier en remplacement de l'huile de poisson",
    conseilProprietaire: null,
    preuve: 'etabli',
    controle: null,
  },
];

// Règle garde plantes — injectée dynamiquement si traitement/maladie/gestation
const REGLE_GARDE_PLANTES = {
  id: 'plante-garde',
  declencheur: null,
  consigneMenu: null,
  conseilProprietaire: "Demande l'avis de ton vétérinaire avant d'ajouter des plantes.",
  preuve: 'etabli',
  controle: null,
};

// ── Résolution de conflits ─────────────────────────────────────────────────────
// Règle : une restriction l'emporte toujours sur un ajout.
// Si race-pancreas, race-digestion-sensible ou souci-selles-molles est active,
// l'apport hivernal vient des féculents, pas des lipides.
const IDS_RESTRICTION_GRAISSES = new Set([
  'race-pancreas', 'race-digestion-sensible', 'souci-selles-molles',
]);

function resoudreConflits(regles) {
  if (!regles.some(r => IDS_RESTRICTION_GRAISSES.has(r.id))) return regles;
  return regles.map(r => {
    if (r.id !== 'saison-hiver') return r;
    return Object.assign({}, r, {
      consigneMenu: r.consigneMenu.replace(/lipides/g, 'féculents'),
    });
  });
}

// ── Fonction principale ────────────────────────────────────────────────────────

// chien   : objet profil chien (champs Supabase ou quiz)
// date    : Date ou string ISO (défaut : aujourd'hui)
// Retourne la liste des règles qui s'appliquent à ce chien à cette date.
function reglesPourChien(chien, date) {
  const dateRef = date ? (date instanceof Date ? date : new Date(date)) : new Date();
  const mois = dateRef.getMonth() + 1;
  const saison = saisonDuMois(mois);

  const race = chien.race || '';
  const comportement = normaliser(chien.comportement || '');
  const sensibilites = (Array.isArray(chien.sensibilites) ? chien.sensibilites : []).map(normaliser);
  const digestion = normaliser(chien.digestion || '');
  const allergies = (Array.isArray(chien.allergies) ? chien.allergies : []).map(normaliser);

  const hasRaceArticulations = matchRace(race, RACES_ARTICULATIONS);
  const senior = estSenior(chien);
  const bloquees = plantesBloquees(chien);

  const resultat = [];

  for (const regle of REGLES) {
    const decl = regle.declencheur;
    if (!decl) continue;

    switch (decl.type) {

      case 'saison':
        if (decl.saison !== saison) break;
        if (decl.saison === 'hiver') {
          // Ne s'envoie qu'aux chiens actifs/très actifs ou vivant en extérieur.
          const actNorm = normaliser(chien.activite || '');
          const actif = actNorm === 'actif' || actNorm === 'tres actif';
          const ext = normaliser(chien.environnement || '').includes('exterieur');
          if (actif || ext) resultat.push(regle);
        } else {
          resultat.push(regle);
        }
        break;

      case 'comportement':
        if (decl.motsCles.some(mc => comportement.includes(normaliser(mc)))) {
          resultat.push(regle);
        }
        break;

      case 'race': {
        const raceMatch = Array.isArray(chien.races_reconnues)
          ? matchRacesReconnues(chien.races_reconnues, decl.races)
          : matchRace(race, decl.races);
        if (raceMatch) resultat.push(regle);
        break;
      }

      case 'age':
        if (decl.valeur === 'senior' && senior) resultat.push(regle);
        break;

      case 'souci': {
        const toutTexte = [...sensibilites, digestion].join(' ');
        if (decl.termes.some(t => toutTexte.includes(normaliser(t)))) resultat.push(regle);
        break;
      }

      case 'plante': {
        if (bloquees) break;
        switch (decl.condition) {
          case 'adulte-toujours': {
            // Garde chiot : pas de curcuma ni gingembre pour les chiots
            if (estChiot(chien)) break;
            // Garde oxalate : pas de curcuma pour les races à risque d'oxalates
            if (regle.id === 'plante-curcuma') {
              const hasOxalate = Array.isArray(chien.races_reconnues)
                ? matchRacesReconnues(chien.races_reconnues, RACES_OXALATE)
                : matchRace(race, RACES_OXALATE);
              if (hasOxalate) break;
            }
            resultat.push(regle);
            break;
          }
          case 'nausees-transport': {
            const obs = (Array.isArray(chien.observations) ? chien.observations : [])
              .map(o => normaliser(o.texte || '')).join(' ');
            if (obs.includes('nausee') || obs.includes('transport') || obs.includes('mal des transports')) {
              resultat.push(regle);
            }
            break;
          }
          case 'haleine': {
            const obs = (Array.isArray(chien.observations) ? chien.observations : [])
              .map(o => normaliser(o.texte || '')).join(' ');
            if (obs.includes('haleine')) resultat.push(regle);
            break;
          }
          case 'allergie-poisson':
            if (allergies.some(a => a.includes('poisson') || a.includes('saumon') || a.includes('thon'))) {
              resultat.push(regle);
            }
            break;
        }
        break;
      }
    }
  }

  if (bloquees) resultat.push(REGLE_GARDE_PLANTES);

  return resoudreConflits(resultat);
}

module.exports = {
  reglesPourChien,
  resoudreConflits,
  matchRace,
  matchRacesReconnues,
  normaliserRace,
  saisonDuMois,
  REGLES,
  RACES_ARTICULATIONS,
  RACES_CUIVRE,
  RACES_OXALATE,
  RACES_GLUTEN,
  RACES_COEUR_TAURINE,
};
