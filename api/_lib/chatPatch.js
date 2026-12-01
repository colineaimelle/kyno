'use strict';

// Whitelist des colonnes chien existantes dans Supabase.
// Tout champ inconnu est ignoré (loggé) sans faire échouer les autres.
// Colonnes verrouillées exclues : id, user_email, created_at, actif, ordre,
//   prenom_chien, race, sexe, age.
const CHIEN_COLS_AUTORISE = new Set([
  // Profil santé — mis à jour par le chat IA
  'poids', 'poids_historique', 'poids_ideal',
  'allergies', 'sensibilites', 'reactions_allergiques',
  'objectifs', 'activite', 'comportement', 'antecedents', 'score_sante',
  'digestion', 'digestion_historique',
  'maladies',           // jsonb
  'traitements',        // text
  'reaction_statut',    // text
  'mode_alimentaire',   // text
  'alimentation_actuelle', // jsonb
  // Mis à jour par le pipeline de génération ou des fonctions dédiées
  'observations', 'proteine_principale', 'apports', 'batch_special',
  'ingredients_grammes_crus', 'recette', 'recette_verifiee', 'score_bullets',
  'derniere_generation', 'chat_history', 'msg_count', 'msg_count_date',
  // Valeurs nutritionnelles calculées et vérifiées lors de la génération du menu
  'cible_kcal_jour', 'kcal_jour_recette', 'poids_reference_kg', 'apports_calcules_le',
]);

const ETATS_DIGESTION = ['Selles normales', 'Selles molles', 'Diarrhée', 'Constipation', 'Transit irrégulier'];

function normaliserDigestion(val) {
  if (!val || typeof val !== 'string') return null;
  const exact = ETATS_DIGESTION.find(e => e.toLowerCase() === val.trim().toLowerCase());
  if (exact) return exact;
  const v = val.toLowerCase();
  if (/diarr/.test(v))                  return 'Diarrhée';
  if (/constip/.test(v))                return 'Constipation';
  if (/molle|mou\b|mous/.test(v))       return 'Selles molles';
  if (/normal|régulier|stable/.test(v)) return 'Selles normales';
  return 'Transit irrégulier';
}

/**
 * Construit le patch chien à partir des updates IA confirmées.
 * @param {object} updates  — champs confirmés par l'IA
 * @param {object} profile  — profil courant du chien (données client)
 * @param {string} today    — YYYY-MM-DD (timezone Paris)
 * @returns {{ chienPatch: object, ignoredFields: string[] }}
 */
function buildChienPatch(updates, profile, today) {
  const patch = { ...updates };

  // allergies → fusionner avec les existantes (pas de doublon)
  if (Array.isArray(updates.allergies) && updates.allergies.length > 0) {
    const existing = Array.isArray(profile.allergies) ? profile.allergies : [];
    patch.allergies = [...new Set([...existing, ...updates.allergies])];
  }

  // poids_historique → calculé côté serveur, dédoublonné par jour, sans troncature
  if (updates.poids != null) {
    const existingPoids = Array.isArray(profile.poids_historique) ? profile.poids_historique : [];
    const without = existingPoids.filter(e => e.label !== today);

    // Historique vide + poids existant : enregistrer l'ancien poids daté du created_at
    let baseHistory = without;
    if (baseHistory.length === 0 && profile.poids != null) {
      const createdDate = profile.created_at
        ? new Date(profile.created_at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
        : null;
      if (createdDate && createdDate !== today) {
        baseHistory = [{ label: createdDate, poids: profile.poids }];
      }
    }
    patch.poids_historique = [...baseHistory, { label: today, poids: updates.poids }];
  }

  // Colonnes text en base → sérialiser si l'IA envoie un array
  if (Array.isArray(patch.objectifs)) {
    patch.objectifs = JSON.stringify(patch.objectifs);
  }
  if (Array.isArray(patch.reactions_allergiques)) {
    patch.reactions_allergiques = JSON.stringify(patch.reactions_allergiques);
  }

  // digestion → normalisation vers liste fermée (élimine la temporalité et les phrases longues)
  if (patch.digestion != null) {
    patch.digestion = normaliserDigestion(patch.digestion);
  }

  // digestion_historique → appendre l'état daté (une entrée par jour max)
  if (patch.digestion != null) {
    const existingHist = Array.isArray(profile.digestion_historique) ? profile.digestion_historique : [];
    const withoutToday = existingHist.filter(e => e.date !== today);
    patch.digestion_historique = [...withoutToday, { date: today, etat: patch.digestion }];
  }

  // Filtrer par whitelist — champs inconnus ignorés, pas envoyés à Supabase
  const chienPatch = {};
  const ignoredFields = [];
  Object.entries(patch).forEach(([k, v]) => {
    if (CHIEN_COLS_AUTORISE.has(k)) chienPatch[k] = v;
    else ignoredFields.push(k);
  });

  return { chienPatch, ignoredFields };
}

module.exports = { buildChienPatch, CHIEN_COLS_AUTORISE, normaliserDigestion };
