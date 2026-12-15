'use strict';

// Calcul déterministe du CMV Vit'i5 (Laboratoire A.N.E, Dr G. Blanchard).
// Jamais exécuté par l'IA — côté serveur uniquement.

const PRODUIT_LABELS = {
  orange: "Vit'i5 Orange",
  senior: "Vit'i5 Bleu Senior",
  rouge:  "Vit'i5 Rouge",
};

// ── Normalisation locale (même logique que regles.js) ─────────────────────────
function _norm(s) {
  return (s || '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['']/g, ' ').replace(/\s+/g, ' ').trim();
}

function _ageEnAns(ageNorm) {
  if (ageNorm.includes('moins de 6 mois')) return 0;
  if (ageNorm.includes('6 mois'))          return 0.5;
  if (ageNorm.includes('1 a 3'))           return 2;
  if (ageNorm.includes('3 a 7'))           return 5;
  if (ageNorm.includes('7 a 10'))          return 8.5;
  if (ageNorm.includes('plus de 10'))      return 11;
  const m = ageNorm.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 5;
}

// ── Choix du produit ──────────────────────────────────────────────────────────
// Retourne 'orange' | 'senior' | 'rouge' | null (maladie ou traitement → vétérinaire)
function choisirProduitCMV(chien) {
  const maladies = Array.isArray(chien.maladies) ? chien.maladies
    : (Array.isArray(chien.maladiesDiagnostiquees) ? chien.maladiesDiagnostiquees : []);
  const traitements = _norm(chien.traitements || '');
  const traitActif = traitements.length > 0 && traitements !== 'aucun';

  if (maladies.length > 0 || traitActif) return null;

  const mode = _norm(chien.mode_alimentaire || chien.modeAlimentaire || '');
  if (mode.includes('mixte')) return 'rouge';

  const ans = _ageEnAns(_norm(chien.age || ''));
  return ans >= 8 ? 'senior' : 'orange';
}

// ── Calcul de dose ─────────────────────────────────────────────────────────────
// 10 ml pour 250 g viande/poisson crus, arrondi à la demi-dosette (5 ml), minimum 5 ml.
// 10 ml ≈ 8 g selon la notice.
function calculerDoseCMV(grammes) {
  if (!grammes || grammes <= 0) return 5;
  const raw = grammes * 10 / 250;
  return Math.max(5, Math.round(raw / 5) * 5);
}

// ── Détection viande/poisson ───────────────────────────────────────────────────
const _VP_MOTS = [
  'boeuf', 'poulet', 'dinde', 'porc', 'agneau', 'lapin', 'veau', 'canard',
  'cheval', 'bison', 'sanglier', 'cerf', 'chevreuil', 'mouton', 'oie', 'caille',
  'saumon', 'thon', 'cabillaud', 'sardine', 'hareng', 'maquereau', 'bar', 'daurade',
  'truite', 'tilapia', 'crevette', 'merlan', 'lieu', 'anchois',
  'viande', 'poisson', 'volaille', 'abats', 'foie', 'coeur', 'rein', 'rate',
  'poumon', 'langue', 'cervelle', 'triperie', 'muscle',
];

function _estViandePoisson(nom) {
  if (!nom || typeof nom !== 'string') return false;
  const n = _norm(nom);
  return _VP_MOTS.some(m => n.includes(m));
}

function grammesViandePoisson(ingredientsGrammesCrus) {
  if (!Array.isArray(ingredientsGrammesCrus)) return 0;
  return ingredientsGrammesCrus
    .filter(ing => _estViandePoisson(ing.name))
    .reduce((sum, ing) => sum + (parseFloat(ing.qty_g_jour) || 0), 0);
}

// ── Texte d'affichage (menu + email) ──────────────────────────────────────────
// Retourne la chaîne à afficher dans recette.ingredients[CMV].qty.
function doseCMVForMenu(chien, grammes) {
  const produit = choisirProduitCMV(chien);
  if (!produit) return "Choix du produit et dose à valider avec ton vétérinaire";
  const ml = calculerDoseCMV(grammes);
  const g  = Math.round(ml * 0.8);
  return `${PRODUIT_LABELS[produit]} : ${ml} ml par jour (≈ ${g} g), à mélanger au moment de servir, sur la ration tiédie : ne pas cuire ni chauffer`;
}

// ── Injection dans un objet menuData ──────────────────────────────────────────
// Met à jour :
//   - recette.ingredients[CMV].qty     → texte complet (espace client)
//   - mc.batch_special                  → référence courte "Vit'i5 X ml" (email)
function injecterDoseCMV(menuData, chienMap) {
  if (!menuData || !Array.isArray(menuData.chiens)) return;
  for (const mc of menuData.chiens) {
    const chien = chienMap[mc.chien_id] || chienMap[String(mc.chien_id)];
    if (!chien) continue;
    const grammes = grammesViandePoisson(mc.ingredients_grammes_crus);
    const texte   = doseCMVForMenu(chien, grammes);

    // espace client : texte complet dans recette.ingredients
    if (mc.recette && Array.isArray(mc.recette.ingredients)) {
      for (const ing of mc.recette.ingredients) {
        if (ing.name && _norm(ing.name).includes('cmv')) {
          ing.qty = texte;
        }
      }
    }

    // email : référence courte dans batch_special
    if (typeof mc.batch_special === 'string' && /\bcmv\b/i.test(mc.batch_special)) {
      const produit = choisirProduitCMV(chien);
      const shortRef = produit
        ? `${PRODUIT_LABELS[produit]} : ${calculerDoseCMV(grammes)} ml`
        : 'CMV à valider avec le vétérinaire';
      mc.batch_special = mc.batch_special.replace(/\bCMV\b[^,+()\n]*/gi, shortRef);
    }
  }
}

module.exports = {
  choisirProduitCMV,
  calculerDoseCMV,
  grammesViandePoisson,
  doseCMVForMenu,
  injecterDoseCMV,
  PRODUIT_LABELS,
};
