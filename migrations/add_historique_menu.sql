-- Migration : table historique_menu (Kyno+ — 4 semaines de menus)
-- À exécuter dans l'éditeur SQL de Supabase (Settings > SQL Editor)
-- Idempotente : CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS.
-- À exécuter en même temps que l'étape 2 du nouvel espace.
--
-- Contexte : aujourd'hui chien.recette est écrasée à chaque génération (pas d'historique).
-- Cette table conserve jusqu'à N menus par chien, utilisés par l'onglet "Mon menu" en Kyno+.
-- Le cron, magic-link et chat insèrent une ligne ICI avant d'écraser chien.recette.
-- Kyno  → SELECT LIMIT 1  (menu courant seulement, même source que chien.recette).
-- Kyno+ → SELECT LIMIT 4 ORDER BY semaine_debut DESC.

-- ── 1. Table ─────────────────────────────────────────────────────────────────
-- chien.id est de type uuid (voir migrations/add_table_chien.sql)
CREATE TABLE IF NOT EXISTS historique_menu (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  chien_id      uuid        NOT NULL REFERENCES chien(id) ON DELETE CASCADE,
  semaine_debut date        NOT NULL,
  recette       jsonb,
  courses       jsonb,
  batch_steps   jsonb,
  cree_le       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT historique_menu_chien_semaine_unique UNIQUE (chien_id, semaine_debut)
);

COMMENT ON TABLE historique_menu IS
  'Historique des menus hebdomadaires par chien. Kyno : 1 semaine visible ; Kyno+ : 4 semaines.';
COMMENT ON COLUMN historique_menu.semaine_debut IS
  'Lundi de la semaine (format YYYY-MM-DD). Clé de déduplication avec chien_id.';

-- ── 2. Index ─────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_historique_menu_chien_id
  ON historique_menu (chien_id, semaine_debut DESC);

-- ── 3. RLS ───────────────────────────────────────────────────────────────────
ALTER TABLE historique_menu ENABLE ROW LEVEL SECURITY;

-- Lecture : uniquement le propriétaire du chien (via le JWT Supabase Auth).
-- La jointure avec chien vérifie l'appartenance sans exposer les données d'autres chiens.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'historique_menu' AND policyname = 'historique_menu_select_own'
  ) THEN
    CREATE POLICY historique_menu_select_own ON historique_menu
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM chien
          WHERE chien.id = historique_menu.chien_id
            AND chien.user_email = auth.email()
        )
      );
  END IF;
END$$;

-- Écriture (INSERT / UPDATE / DELETE) : service_role uniquement.
-- Aucune policy d'écriture → le rôle 'authenticated' ne peut pas écrire.
-- Les routes API utilisent SUPABASE_SERVICE_KEY (service_role) pour insérer.
--
-- Note : en Supabase, l'absence de policy d'écriture pour 'authenticated'
-- avec RLS activé revient à un refus implicite (deny by default).
-- Si besoin d'une policy explicite :
--
-- CREATE POLICY historique_menu_insert_service ON historique_menu
--   FOR INSERT
--   WITH CHECK (auth.role() = 'service_role');
