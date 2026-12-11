-- Migration : races_reconnues sur chien + table races_non_reconnues
-- À exécuter dans Supabase SQL Editor (service_role).

-- C. races_reconnues : noms canoniques du référentiel (0–2 entrées)
ALTER TABLE chien ADD COLUMN IF NOT EXISTS races_reconnues jsonb;

-- H. Table de suivi des races non reconnues dans le référentiel
CREATE TABLE IF NOT EXISTS races_non_reconnues (
  saisie_normalisee  text        PRIMARY KEY,
  saisie_brute       text        NOT NULL,
  nb_occurrences     integer     NOT NULL DEFAULT 1,
  premiere_vue       timestamptz NOT NULL DEFAULT now(),
  derniere_vue       timestamptz NOT NULL DEFAULT now()
);

-- RLS : lecture et écriture service_role uniquement
ALTER TABLE races_non_reconnues ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'races_non_reconnues' AND policyname = 'service_role_only'
  ) THEN
    CREATE POLICY service_role_only ON races_non_reconnues
      FOR ALL
      USING (auth.role() = 'service_role')
      WITH CHECK (auth.role() = 'service_role');
  END IF;
END $$;

-- Upsert pour nb_occurrences et derniere_vue (appelé par _signalerRaceNonReconnue)
-- ON CONFLICT (saisie_normalisee) DO UPDATE SET
--   nb_occurrences = races_non_reconnues.nb_occurrences + 1,
--   saisie_brute   = EXCLUDED.saisie_brute,
--   derniere_vue   = now();
-- Note : le code serveur utilise Prefer: resolution=merge-duplicates ; ce comportement
-- nécessite une règle d'exclusion sur la clé primaire, pas de trigger.
