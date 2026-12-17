-- Migration : étape 2 du cadre santé (branche cadre-sante)
-- Idempotente : ADD COLUMN IF NOT EXISTS uniquement, jamais de suppression.
-- À exécuter dans Supabase → SQL Editor avant le déploiement de cadre-sante.

-- ── 1. Aliments à exclure (remplace conceptuellement "allergies") ──────────────
-- aliments_exclus : tableau jsonb d'aliments à ne jamais inclure dans les menus.
-- raison_exclusion : raison facultative renseignée par le maître, sans effet sur le calcul.
ALTER TABLE chien ADD COLUMN IF NOT EXISTS aliments_exclus   jsonb;
ALTER TABLE chien ADD COLUMN IF NOT EXISTS raison_exclusion  text;

-- ── 2. Gestation / allaitement ────────────────────────────────────────────────
-- Valeurs : 'gestante' | 'allaitante' | 'non'
-- Posé seulement aux femelles non stérilisées lors du quiz.
ALTER TABLE chien ADD COLUMN IF NOT EXISTS gestation  text;

-- ── 3. Âge en mois (précision pour les moins de 2 ans) ───────────────────────
ALTER TABLE chien ADD COLUMN IF NOT EXISTS age_mois  smallint;

-- ── 4. Statut du chien ────────────────────────────────────────────────────────
-- actif | pause_chiot | pause_gestation | pause_sante
ALTER TABLE chien ADD COLUMN IF NOT EXISTS statut_chien  text NOT NULL DEFAULT 'actif';
-- date_reprise : date de reprise prévue (chiot : adulte estimé ; gestation : non renseignée au lancement)
ALTER TABLE chien ADD COLUMN IF NOT EXISTS date_reprise  date;

-- ── 5. Migration des allergies existantes → aliments_exclus (sans perte) ─────
-- À exécuter une seule fois. Les nouvelles soumissions écrivent dans les deux colonnes ;
-- cette requête copie rétroactivement pour les chiens déjà en base.
-- Idempotente : la garde `aliments_exclus IS NULL` protège les lignes déjà migrées.
UPDATE chien
  SET aliments_exclus = allergies
  WHERE allergies IS NOT NULL
    AND aliments_exclus IS NULL
    AND jsonb_typeof(allergies) = 'array'
    AND jsonb_array_length(allergies) > 0;
