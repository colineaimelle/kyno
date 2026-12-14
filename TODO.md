# TODO — Chantiers en attente

## Jour J avec Vercel Pro : cron orphelins toutes les 15 min

Passer le cron `cron-rapport-orphelins` de `0 5 * * *` (1×/jour, contrainte Hobby) à `*/15 * * * *` dans `vercel.json`.
Hobby : 1 cron/jour, production uniquement. Pro : fréquence libre.

---

## quiz-complet.html — Question jour d'envoi

Lors de l'intégration du nouveau quiz 35 questions (`quiz-complet.html`),
ajouter la question suivante **entre Q34 (attentes libres) et Q35 (email + offre)**.

### Libellé et structure (reproduire le style Cormorant/DM Sans existant)

```html
<!-- Q35 — JOUR D'ENVOI (insérer avant le step email/offre) -->
<div class="q-card" data-step="35">
  <div class="q-eyebrow">Préférences</div>
  <h2 class="q-title">Quel jour veux-tu<br><em>recevoir ton menu ?</em></h2>
  <p class="q-sub">Tu pourras le modifier à tout moment depuis ton espace Kyno.</p>
  <div class="opts grid2" id="jourEnvoiOpts">
    <button class="opt selected" onclick="pickJour(this,1)"><span class="opt-check"></span>Lundi</button>
    <button class="opt" onclick="pickJour(this,2)"><span class="opt-check"></span>Mardi</button>
    <button class="opt" onclick="pickJour(this,3)"><span class="opt-check"></span>Mercredi</button>
    <button class="opt" onclick="pickJour(this,4)"><span class="opt-check"></span>Jeudi</button>
    <button class="opt" onclick="pickJour(this,5)"><span class="opt-check"></span>Vendredi</button>
    <button class="opt" onclick="pickJour(this,6)"><span class="opt-check"></span>Samedi</button>
    <button class="opt" onclick="pickJour(this,7)"><span class="opt-check"></span>Dimanche</button>
  </div>
</div>
```

### JS à ajouter dans le bloc `<script>`

```js
// Initialiser la valeur par défaut
A['jourEnvoi'] = 1;

function pickJour(btn, val) {
  document.querySelectorAll('#jourEnvoiOpts .opt').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  A['jourEnvoi'] = val;
}
```

### Dans la soumission finale, ajouter au body envoyé à `/api/generate`

```js
jourEnvoi: A['jourEnvoi'] || 1,
```

### Notes
- Décaler l'ancien step 35 (email + offre) en step 36, et mettre TOTAL = 36.
- La valeur `jourEnvoi` est déjà traitée côté serveur dans `api/generate.js` (validation 1-7).

---

## Sécurité — Ticket séparé (ne pas corriger ici)

Voir rapport RLS dans le commit du chantier jour_envoi.

---

## Migration Sonnet 5.5 (janvier, après lancement)

**À ne faire qu'après le lancement du 4 janvier.** Changer `MODELE_CLAUDE` dans `api/_lib/modele.js`, puis adapter :

### Points bloquants (erreur 400 si non corrigés)

1. **`tool_choice`** : Sonnet 5.5 refuse `{type:"tool"}` et `{type:"any"}` → passer à `{type:"auto"}` + `strict:true` sur chaque outil dans `tools[]`. Ajouter une nouvelle tentative si le modèle ne renvoie pas de bloc `tool_use` (c'est possible avec `auto`).

2. **Thinking activé par défaut** : sans champ `thinking`, Sonnet 5.5 pense avant chaque réponse (adaptive). Ajouter `thinking: {type:"between_tools"}` dans les 3 appels API pour supprimer la réflexion initiale. (`{type:"disabled"}` → erreur 400 sur 5.5.)

### Points à adapter

3. **`max_tokens`** : avec `between_tools`, le quota couvre thinking + texte. Prévoir environ +30 % de tokens pour le même texte qu'avec 4.6. Revoir : `generate.js` 8192 → 12 000, `genererMenuChien.js` idem, `chat.js` 2500 → 3500.

4. **Coût** : Sonnet 5.5 est moins cher ($2/$10 vs $3/$15 MTok), mais +30 % de tokens → à recalculer au réel sur quelques profils.

5. **`output_config: {effort}`** (optionnel) : `"low"`, `"medium"`, `"high"`. Peut contrôler la profondeur du raisonnement entre outils. Tester sans d'abord.

6. **`anthropic-version`** : `2023-06-01` reste compatible, pas de changement forcé.

7. **Parsing `content[]`** : `.find(b => b.type === 'tool_use')` est déjà safe — aucun changement.

### Process de validation

Tester sur **3 profils** (un Labrador, un chien à intolérance, un Chihuahua senior) et comparer les rapports avant/après bascule. Vérifier que les sections ne sont pas vides et que le genre est neutralisé.
