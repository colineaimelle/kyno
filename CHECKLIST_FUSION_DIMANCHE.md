# Checklist de fusion dimanche 20 décembre

Branche `charte-kyno` → `main`. Fusion dimanche 20 décembre, déploiement lundi 21 décembre (distribution des flyers QR code `/bilan`).

---

## 0. Tâches de Coline avant la fusion

- [ ] **Vercel Pro** : vérifier que le compte est bien en plan Pro (requis pour les crons et les fonctions longues)
- [ ] **Crédits Anthropic** : vérifier le solde et activer la **recharge automatique** (chaque quiz coûte un appel à l'API)
- [ ] **Ancien lien de paiement Stripe** : désactiver ou archiver l'ancien lien, pour qu'il ne soit plus accessible pendant la pré-ouverture
- [ ] **Exécuter la migration SQL** `migrations/preouverture_rate_limit.sql` dans l'éditeur SQL Supabase (projet production). Crée la table `rate_limit_logs` (rate limiting du bilan gratuit). La migration est idempotente (`IF NOT EXISTS`).

---

## 1. Variables d'environnement Vercel

À vérifier/ajouter dans Vercel, **en Production et en Preview**, avant la fusion :

| Variable | Valeur attendue | Notes |
| --- | --- | --- |
| `MODE_PREOUVERTURE` | `1` | Passe à `0` le 4 janvier pour ouvrir l'espace client |
| `ADMIN_EMAILS` | ton adresse email (virgule-séparée si plusieurs) | Donne accès à l'espace client pendant la pré-ouverture |
| `SITE_URL` | `https://monkyno.fr` | URL de base utilisée dans les emails et les liens magiques |
| `CONTACT_EMAIL` | `bonjour@monkyno.fr` | Fallback déjà mis à jour dans le code ; vérifier que la variable est bien définie |
| `CRON_SECRET` | valeur existante | Le cron est maintenant bloqué si cette variable est absente — vérifier qu'elle est définie |
| `SUPABASE_URL` | URL projet Supabase | Déjà en place |
| `SUPABASE_SERVICE_KEY` | clé service_role | Déjà en place — utilisée par le guard admin pour vérifier la session via Supabase Auth |
| `ANTHROPIC_API_KEY` | clé Anthropic | Déjà en place |
| `BREVO_API_KEY` | clé Brevo | Déjà en place |
| `ALERT_EMAIL` | adresse de réception des alertes cron | Déjà en place |

---

## 2. Configuration Supabase

- [ ] **Authentication > URL Configuration** : `Site URL` → `https://monkyno.fr/login.html` (garder les Redirect URLs existantes sans les modifier)
- [ ] **GitHub Actions secrets** : vérifier que `VERCEL_URL` pointe bien vers `https://monkyno.fr` (utilisé par `keep-alive.yml` et `weekly-menu.yml`)

---

## 3. Nettoyage de code avant fusion

- [ ] **Supprimer les deux logs `[connexion:debug]` dans `api/connexion.js`** (lignes ~141-148 : les `console.log` qui logguent `redirect_to` contenant un token OTP Supabase). Faire un commit de cleanup sur `charte-kyno` avant la fusion.

---

## 4. Validation sur la preview (samedi)

Parcours complet avec `MODE_PREOUVERTURE=1` sur la preview Vercel :

- [ ] `/bilan` → redirige bien vers `/quiz.html` (HTTP 302 — non mis en cache par les navigateurs)
- [ ] Quiz complet → rapport envoyé par email → **email sans bouton "Accéder à mon espace"**, remplacé par "Rendez-vous le 4 janvier"
- [ ] Fin du quiz → page `/bientot.html` ("Rendez-vous le 4 janvier")
- [ ] Accès direct `/espace-client.html` → redirige vers `/bientot.html`
- [ ] Accès direct `/acces.html` → redirige vers `/bientot.html`
- [ ] Accès direct `/connexion.html` → redirige vers `/bientot.html`
- [ ] Accès direct `/login.html` → redirige vers `/bientot.html`
- [ ] **Compte admin** (email dans `ADMIN_EMAILS`) : accès normal à l'espace client, sans redirect
- [ ] API `/api/chat` sans JWT → 403 `{ "error": "Ouverture le 4 janvier" }`
- [ ] Rate limiting : remplir le quiz 4 fois avec la même IP → la 5e tentative retourne "Limite atteinte"
- [ ] `bientot.html` : bouton "Faire le bilan d'un autre chien" → `/bilan` → `/quiz.html`
- [ ] Pages légales accessibles depuis toutes les pages publiques : le footer contient un lien CGV et un lien Politique de confidentialité sur toutes les pages (quiz, connexion, acces, login, bientot, espace-client). Note : les mentions légales (éditeur Elycoop, SIREN, directeur de publication) se trouvent dans la CGV (article 1 de `cgv.html`) — il n'y a pas de page "mentions légales" séparée, ce qui est légalement suffisant si le lien CGV est visible depuis toutes les pages.

---

## 5. Fusion

- [ ] PR `charte-kyno` → `main` validée sur la preview
- [ ] Merge (pas squash) pour conserver l'historique des commits
- [ ] Vérifier que le déploiement Vercel production s'est bien déclenché et terminé

---

## 6. Vérifications en production (dimanche soir après la fusion)

- [ ] **Test du QR code depuis un téléphone** : scanner le QR code `/bilan` sur monkyno.fr → redirige vers `/quiz.html`
- [ ] **Quiz complet en production** : remplir le quiz jusqu'au bout → vérifier l'email reçu (sans bouton "Accéder à mon espace") → page `/bientot.html` affichée
- [ ] Accès `/espace-client.html` → redirige vers `/bientot.html`
- [ ] Compte admin : accès normal à l'espace client

---

## 7. Crons après la fusion (ce qu'ils font)

| Déclencheur | Cron | Heure | Ce qu'il fait |
| --- | --- | --- | --- |
| Vercel | `cron-rapport-orphelins` | 5h UTC (6h Paris hiver) | Détecte les chiens sans rapport_html depuis plus de 10 min et envoie une alerte email ; **purge les adresses IP de `rate_limit_logs` de plus de 7 jours** (RGPD) |
| GitHub Action (`weekly-menu.yml`) | `cron-menu` | 5h UTC (6h Paris hiver) | Génère les menus du jour pour les comptes `beta` et `actif` uniquement — **aucun menu pour les comptes `waitlist`** |
| GitHub Action (`keep-alive.yml`) | `ping-db` | 6h UTC (7h Paris hiver) | Ping Supabase pour éviter la pause automatique sur le plan gratuit |

**Comptes beta après la fusion** : non affectés par `MODE_PREOUVERTURE` — ils reçoivent leurs menus normalement. Leurs accès à l'espace client sont bloqués (guard pré-ouverture) jusqu'au 4 janvier sauf si leur email est dans `ADMIN_EMAILS`.

---

## 8. Ouverture complète — 4 janvier

- [ ] Dans Vercel Production : passer `MODE_PREOUVERTURE` à `0` — **aucun redéploiement de code nécessaire**
- [ ] Vérifier qu'un compte non-admin peut bien accéder à l'espace client après le changement
- [ ] Vérifier que les emails envoyés après le passage à `0` incluent à nouveau le bouton "Accéder à mon espace"

---

## 9. Retour arrière si problème critique en production

1. Vercel > Deployments → promouvoir le déploiement `main` précédent (Instant Rollback)
2. Si le problème vient d'une variable d'environnement, la corriger dans Vercel sans redéploiement de code

---

## Rappels techniques

- **Guard admin** : vérifie la session via `GET /auth/v1/user` (Supabase Auth) avec la `SUPABASE_SERVICE_KEY`. Compatible avec les clés asymétriques des projets Supabase récents. Pas de `SUPABASE_JWT_SECRET` requis.
- **Migration SQL** : exécutée par Coline dans l'éditeur SQL Supabase, jamais par Claude Code.
- **Adresses IP** : supprimées automatiquement après 7 jours par le cron quotidien — mentionné dans `confidentialite.html` et `TEXTE_CONFIDENTIALITE.md`.
- **Prochaines étapes après le 4 janvier** : étapes 2, 3, 5, 4, 6 du BRIEF_CADRE_SANTE (dans cet ordre).

---

## Commits de la branche

| Hash | Description |
| --- | --- |
| `6ce2b4b` | Étape 1 BRIEF_CADRE_SANTE : cadre santé, lexique interdit |
| `7924190` | Sections A–G BRIEF_PREOUVERTURE : mode pré-ouverture, rate limiting, sécurité |
| `d6f30ca` | Ajustements : redirections 302, purge IP RGPD, politique confidentialité |
| *(commit suivant)* | Guard admin via Supabase Auth (ce commit) |
