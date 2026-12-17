'use strict';

// Calcule le statut d'un chien à partir des données du quiz.
// Statuts : actif | pause_chiot | pause_gestation | pause_sante

const { chercherRace, gabaritEntry } = require('./races');

// Seuil d'âge adulte en mois selon le gabarit.
// grand/géant → 18 mois ; petit/moyen/très petit → 12 mois ; croisé/inconnu → 18 mois (prudence).
function getSeuilAdulte(race) {
  if (!race) return 18;
  const entry = chercherRace(race);
  if (!entry) return 18;
  const gabarit = gabaritEntry(entry);
  return (gabarit === 'grand' || gabarit === 'géant') ? 18 : 12;
}

// Retourne true si le chien est encore chiot selon la tranche d'âge et les mois.
function estChiotAge(age, ageMois, race) {
  const norm = (age || '').toLowerCase();
  if (norm.includes('moins de 6') || norm.includes('6 mois')) return true;
  if (norm.includes('1 à 3') || norm.includes('1 a 3')) {
    if (ageMois != null) return ageMois < getSeuilAdulte(race);
    return false;
  }
  return false;
}

// Retourne le statut chien : actif | pause_chiot | pause_gestation | pause_sante.
// data : objet issu du quiz (age, age_mois, race, gestation)
// maladies : tableau de strings (peut être vide)
// traitements : string ou null
function computeStatutChien(data, maladies, traitements) {
  const gestation = data.gestation || '';
  if (gestation === 'gestante' || gestation === 'allaitante') return 'pause_gestation';
  if ((Array.isArray(maladies) && maladies.length > 0) || traitements) return 'pause_sante';
  if (estChiotAge(data.age, data.age_mois, data.race)) return 'pause_chiot';
  return 'actif';
}

// Retourne la date de reprise ISO (YYYY-MM-DD) pour un chiot, ou null si inconnue.
function computeDateReprise(data, statut) {
  if (statut !== 'pause_chiot') return null;
  const ageMois = data.age_mois != null ? parseInt(data.age_mois, 10) : null;
  if (ageMois == null) return null;
  const seuil = getSeuilAdulte(data.race || '');
  const restants = seuil - ageMois;
  if (restants <= 0) return null;
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + restants, 1);
  return date.toISOString().slice(0, 10);
}

module.exports = { computeStatutChien, computeDateReprise, estChiotAge, getSeuilAdulte };
