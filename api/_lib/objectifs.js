'use strict';

// Normalise la colonne TEXT objectifs (Supabase) vers un tableau de chaînes.
// Accepte :
//   - tableau de chaînes             : ["perte de poids"]
//   - tableau d'objets {nom}         : [{nom:"perte de poids", progress:0}]
//   - chaîne JSON de l'un ou l'autre : '["perte de poids"]'
//   - chaîne CSV                     : "perte de poids, digestion"
//   - null / undefined               : []
function lireObjectifs(valeur) {
  let arr;

  if (Array.isArray(valeur)) {
    arr = valeur;
  } else if (typeof valeur === 'string' && valeur.trim()) {
    const s = valeur.trim();
    if (s.startsWith('[')) {
      try { arr = JSON.parse(s); } catch { arr = []; }
      if (!Array.isArray(arr)) arr = [];
    } else {
      return s.split(',').map(x => x.trim()).filter(Boolean);
    }
  } else {
    return [];
  }

  return arr.map(item => {
    if (typeof item === 'string') return item;
    if (item && typeof item.nom === 'string') return item.nom;
    return null;
  }).filter(Boolean);
}

module.exports = { lireObjectifs };
