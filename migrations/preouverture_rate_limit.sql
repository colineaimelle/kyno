-- Migration : table rate_limit_logs pour la limitation des abus sur /api/generate
-- À exécuter dans l'éditeur SQL Supabase (projet production).

CREATE TABLE IF NOT EXISTS rate_limit_logs (
  id         uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  email      text,
  ip         text,
  action     text NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_logs_ip_created
  ON rate_limit_logs (ip, created_at);

CREATE INDEX IF NOT EXISTS idx_rate_limit_logs_email_created
  ON rate_limit_logs (email, created_at);

ALTER TABLE rate_limit_logs ENABLE ROW LEVEL SECURITY;

-- Seul le service_role peut lire et écrire dans cette table.
-- Les rôles anon et authenticated n'ont volontairement aucune politique :
-- avec RLS activé, l'absence de politique équivaut à un refus total.
CREATE POLICY "service_role_all" ON rate_limit_logs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
