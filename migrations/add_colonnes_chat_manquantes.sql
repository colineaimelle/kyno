-- Migration : colonnes manquantes pour le chat (api/chat.js)
-- Idempotente : ADD COLUMN IF NOT EXISTS uniquement, aucune suppression ni modification de données.
--
-- Problème résolu : un champ inconnu dans un PATCH Supabase fait échouer TOUT le PATCH,
-- y compris le poids. Ces colonnes sont utilisées par chat.js mais absentes de la table chien.

-- État des selles / digestion (dernière valeur connue)
ALTER TABLE chien ADD COLUMN IF NOT EXISTS digestion            text;

-- Historique daté de la digestion : [{date, etat}] — pour le futur rapport vétérinaire
ALTER TABLE chien ADD COLUMN IF NOT EXISTS digestion_historique jsonb DEFAULT '[]'::jsonb;

-- Antécédents médicaux
ALTER TABLE chien ADD COLUMN IF NOT EXISTS antecedents          text;

-- sensibilites (jsonb) et comportement (text) existent déjà dans la table chien.
