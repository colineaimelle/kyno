-- Migration : colonnes d'abonnement dans la table "user"
-- À exécuter dans l'éditeur SQL de Supabase (Settings > SQL Editor)
-- Idempotente : ADD COLUMN IF NOT EXISTS uniquement, aucune suppression ni modification de données.
--
-- ⚠️  ATTENTION — COLONNES POTENTIELLEMENT DÉJÀ PRÉSENTES EN BASE :
--   • "formule"               : lue par chat.js et espace-client.html depuis plusieurs semaines.
--                               Si elle existe déjà, ADD COLUMN IF NOT EXISTS est silencieux (pas d'erreur,
--                               pas de changement de type ni de valeur par défaut).
--   • "subscription_started_at" : même situation.
--   Vérifie dans Table Editor → user → Columns si ces colonnes sont déjà là avant d'exécuter.

-- ── 1. Nouvelles colonnes abonnement ────────────────────────────────────────
ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS formule               text        NOT NULL DEFAULT 'gratuit',
  ADD COLUMN IF NOT EXISTS subscription_started_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS periode               text        NOT NULL DEFAULT 'mensuel',
  ADD COLUMN IF NOT EXISTS fondateur             boolean     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS echeance              date        NULL,
  ADD COLUMN IF NOT EXISTS paiement_statut       text        NOT NULL DEFAULT 'aucun';

COMMENT ON COLUMN "user".formule IS
  'Offre active : gratuit | kyno | kyno_plus. Modifiable uniquement via service_role.';
COMMENT ON COLUMN "user".subscription_started_at IS
  'Date de début du premier abonnement payant. Null tant que le compte est gratuit.';
COMMENT ON COLUMN "user".periode IS
  'Périodicité de facturation : mensuel | annuel.';
COMMENT ON COLUMN "user".fondateur IS
  'Vrai si le compte bénéficie du tarif fondateur (100 premiers). Perdu à la résiliation.';
COMMENT ON COLUMN "user".echeance IS
  'Date de fin de la période de facturation en cours. Null si gratuit ou non renseigné.';
COMMENT ON COLUMN "user".paiement_statut IS
  'Statut du paiement : aucun | actif | en_retard | resilie.';

-- ── 2. Extension du trigger de protection des colonnes sensibles ─────────────
-- Le trigger existant protège : plan, statut, menu_envoye, rapport_envoye,
-- dernier_menu_envoye_le, derniere_relance.
-- On y ajoute les nouvelles colonnes d'abonnement.
CREATE OR REPLACE FUNCTION protect_user_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.role() = 'authenticated' THEN
    IF NEW.plan                     IS DISTINCT FROM OLD.plan                     OR
       NEW.statut                   IS DISTINCT FROM OLD.statut                   OR
       NEW.menu_envoye              IS DISTINCT FROM OLD.menu_envoye              OR
       NEW.rapport_envoye           IS DISTINCT FROM OLD.rapport_envoye           OR
       NEW.dernier_menu_envoye_le   IS DISTINCT FROM OLD.dernier_menu_envoye_le   OR
       NEW.derniere_relance         IS DISTINCT FROM OLD.derniere_relance         OR
       NEW.formule                  IS DISTINCT FROM OLD.formule                  OR
       NEW.subscription_started_at  IS DISTINCT FROM OLD.subscription_started_at  OR
       NEW.periode                  IS DISTINCT FROM OLD.periode                  OR
       NEW.fondateur                IS DISTINCT FROM OLD.fondateur                OR
       NEW.echeance                 IS DISTINCT FROM OLD.echeance                 OR
       NEW.paiement_statut          IS DISTINCT FROM OLD.paiement_statut
    THEN
      RAISE EXCEPTION
        'Modification de colonnes sensibles non autorisée. '
        'Utilisez les routes API avec la clé service.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
-- Le trigger existe déjà (fix_rls_protect_sensitive_columns.sql) — pas besoin de le recréer.
-- La fonction est remplacée en place (CREATE OR REPLACE).
