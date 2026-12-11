-- Migration : table des jetons de connexion en un clic
-- Exécuter une seule fois sur le projet Supabase (rôle postgres ou service_role).
-- Seul le service_role (backend) peut lire/écrire cette table.

CREATE TABLE IF NOT EXISTS public.connexion_jetons (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email      TEXT        NOT NULL,
  hash       TEXT        NOT NULL UNIQUE,  -- SHA-256 hex du jeton brut, jamais le jeton lui-même
  expire_le  TIMESTAMPTZ NOT NULL,
  utilise_le TIMESTAMPTZ DEFAULT NULL,     -- NULL = non utilisé ; rempli à la première utilisation
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS connexion_jetons_hash_idx   ON public.connexion_jetons (hash);
CREATE INDEX IF NOT EXISTS connexion_jetons_email_idx  ON public.connexion_jetons (email);
CREATE INDEX IF NOT EXISTS connexion_jetons_expire_idx ON public.connexion_jetons (expire_le);

ALTER TABLE public.connexion_jetons ENABLE ROW LEVEL SECURITY;
-- Aucune policy = aucun accès anon/authenticated via l'API Supabase publique.
-- Le backend accède uniquement via SUPABASE_SERVICE_KEY (bypass RLS).
