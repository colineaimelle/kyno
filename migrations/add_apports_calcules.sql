-- Migration : colonnes apports calculés (stockés après verifierMenu)
-- Idempotente : ADD COLUMN IF NOT EXISTS uniquement.
--
-- Ces valeurs sont calculées server-side à chaque génération de menu réussie
-- (kcalTotale depuis ingredients_grammes_crus + Ciqual, besoinKcalJour depuis energie.js).
-- Le frontend les lit directement sans recalcul.

ALTER TABLE chien ADD COLUMN IF NOT EXISTS cible_kcal_jour     integer;
ALTER TABLE chien ADD COLUMN IF NOT EXISTS kcal_jour_recette   integer;
ALTER TABLE chien ADD COLUMN IF NOT EXISTS poids_reference_kg  numeric(5,2);
ALTER TABLE chien ADD COLUMN IF NOT EXISTS apports_calcules_le date;
