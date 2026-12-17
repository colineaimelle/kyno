// api/generate.js — v5
// Aligné avec le nouveau quiz 22 questions (jour d'envoi ajouté)
// Champs quiz → Supabase → espace client

const { waitUntil } = require('@vercel/functions');
const { besoinKcalJour } = require('./_lib/energie');
const { reglesPourChien } = require('./_lib/regles');
const { resolveRaces, factsRace, chercherRace, normaliserRace: normaliserRaceRef } = require('./_lib/races');
const { computeStatutChien, computeDateReprise } = require('./_lib/statutChien');
const { MODELE_CLAUDE } = require('./_lib/modele');
const { genererJeton } = require('./_lib/connexion-jeton');
const { sanitizeRapportHtml, stripEmojis, filtrerVocabInterdit } = require('./_lib/sanitize-rapport');
const { choisirComplements, filtrerComplementsRetires, complementsPromptSection } = require('./_lib/complements');
const { isPreouverture } = require('./_lib/preouverture');

// ── TOOL — rapport nutritionnel (outil forcé) ───────────────
const TOOL_RAPPORT = {
  name: 'rapport_nutritionnel',
  description: 'Retourne le rapport nutritionnel narratif complet (12 sections) et l\'encadré "En bref". Règles : pas de "naturopathie", pas de promesse de soin ; verbes : "soutenir", "favoriser", "accompagner".',
  input_schema: {
    type: 'object',
    properties: {
      rapport_markdown: {
        type: 'string',
        description: 'Rapport nutritionnel narratif complet (900-1200 mots), 12 sections structurées avec titres ## en français, **gras** pour les points importants.'
      },
      en_bref: {
        type: 'array',
        description: '3 à 5 points courts résumant les priorités du rapport. Alimentent l\'encadré "En bref" en haut du rapport.',
        items: {
          type: 'object',
          properties: {
            titre:  { type: 'string', description: 'Titre court (5 mots max)' },
            texte:  { type: 'string', description: 'Explication courte (25 mots max)' }
          },
          required: ['titre', 'texte']
        },
        minItems: 3,
        maxItems: 5
      }
    },
    required: ['rapport_markdown', 'en_bref']
  }
};

const SITE_URL = process.env.SITE_URL
  || (process.env.VERCEL_BRANCH_URL ? 'https://' + process.env.VERCEL_BRANCH_URL : null)
  || (process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'https://monkyno.fr');
const EMAIL_ASSETS_URL = process.env.EMAIL_ASSETS_URL || 'https://monkyno.fr';
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || 'bonjour@monkyno.fr';

function reqBaseUrl(req) {
  const proto = ((req && req.headers && req.headers['x-forwarded-proto']) || 'https').split(',')[0].trim();
  const host  = (req && req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '';
  return host ? `${proto}://${host}` : SITE_URL;
}

// ── NEUTRALISATION GENRE (tournures entières, pas d'accord genré) ──────────
function neutraliserGenre(text, prenom) {
  if (!text) return text;
  const nom = prenom ? String(prenom) : 'ton chien';
  return text
    // "tu seras prévenu(e) [par email]" → impersonnel ; absorbe "par email" si déjà présent
    .replace(/\btu\s+(?:en\s+)?seras\s+prévenu(?:e|\(e\))?\s*(?:par\s+email\b)?(?=[\s.,;:!?]|$)/gi, 'on te préviendra par email')
    // "tu es (adv)? attentif|attentive" → "[nom] a de la chance de t'avoir"
    .replace(/\btu\s+es\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?attenti(?:f|ve?)\b/gi, `${nom} a de la chance de t'avoir`)
    // "(adv) attentif|attentive" sans "tu es"
    .replace(/\b(?:si|aussi|très|tellement|vraiment)\s+attenti(?:f|ve?)\b/g, `aux petits soins pour ${nom}`)
    // "maître/propriétaire/tuteur (adv)? attentif|attentive" — contexte propriétaire sans "tu es"
    .replace(/\b(?:un(?:e)?\s+)?(?:maître(?:sse)?|propriétaire|tuteur(?:trice)?)\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?attenti(?:f|ve?)\b/gi, `aux petits soins pour ${nom}`)
    // "toi (qui es)? attentif|attentive" — contexte propriétaire
    .replace(/\btoi(?:\s+qui\s+es?)?\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?attenti(?:f|ve?)\b/gi, `${nom} a de la chance de t'avoir`)
    // "reste attentif" uniquement en tête de phrase (impératif) ou après "tu" (indicatif)
    // — évite de toucher "ton chien reste attentif à son environnement"
    .replace(/(^|[.!?]\s+)reste\s+attenti(?:f|ve?)\b/gi, (_, prefix) => `${prefix}garde un œil sur ${nom}`)
    .replace(/\btu\s+restes?\s+attenti(?:f|ve?)\b/gi, `garde un œil sur ${nom}`)
    // "sois attentif/ve" (impératif, toujours adressé au propriétaire)
    .replace(/\bsois\s+attenti(?:f|ve?)\b/gi, `garde un œil sur ${nom}`)
    // écriture inclusive "attentif(ve)" / "attentif.ve"
    .replace(/\battentif\(ve\)/g, `aux petits soins pour ${nom}`)
    .replace(/\battentif\.ve\b/g, `aux petits soins pour ${nom}`)
    // "tu es (adv)? impliqué(e)" → tournure verbale neutre
    .replace(/\btu\s+es\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?impliqué(?:e?)(?=[\s.,;:!?]|$)/gi, `tu t'y consacres pour ${nom}`)
    // "(adv) impliqué(e)" sans "tu es"
    .replace(/\b(?:si|aussi|très|tellement|vraiment)\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, `aux petits soins pour ${nom}`)
    // "maître/propriétaire/tuteur (adv)? impliqué(e)" — contexte propriétaire
    .replace(/\b(?:un(?:e)?\s+)?(?:maître(?:sse)?|propriétaire|tuteur(?:trice)?)\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?impliqué(?:e?)(?=[\s.,;:!?]|$)/gi, `aux petits soins pour ${nom}`)
    // "toi qui es (adv)? impliqué(e)" — contexte propriétaire
    .replace(/\btoi\s+qui\s+e(?:s|st)\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?impliqué(?:e?)(?=[\s.,;:!?]|$)/gi, `tu t'y consacres pour ${nom}`)
    // écriture inclusive "impliqué(e)" / "impliqué.e"
    .replace(/\bimpliqué\(e\)/g, `aux petits soins pour ${nom}`)
    .replace(/\bimpliqué\.e\b/g, `aux petits soins pour ${nom}`)
    // "sûr(e) de toi" → "en confiance"
    .replace(/\bsûr(?:e)?\s+de\s+toi\b/g, 'en confiance')
    // "prévenu(e)" isolé → "au courant par email"
    .replace(/\bprévenu\(e\)/g, 'au courant par email')
    // "[NomChien], tu..." en tête de phrase → "Tu..." (ne pas interpeller le maître par le prénom du chien)
    .replace(new RegExp('(^|[.!?]\\s+)' + nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ',\\s+tu\\b', 'gim'), '$1Tu');
}

// ── DÉTECTION SECTIONS VIDES ──────────────────────────────
function detecterSectionsVides(markdown) {
  if (!markdown) return true;
  const sections = markdown.split(/^## /m);
  for (let i = 1; i < sections.length; i++) {
    const hasContent = sections[i].split('\n').slice(1).some(l => l.trim().length > 0);
    if (!hasContent) return true;
  }
  return false;
}

const DATE_OUVERTURE = '2027-01-04';
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function isPreLaunch() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) < DATE_OUVERTURE; }

// ── HELPER : fusionner tableau + champ "autre" ─────────────
function mergeAutre(arr, autre, excludeVals = []) {
  const base = Array.isArray(arr)
    ? arr.filter(v => !excludeVals.includes(v) && v !== 'autre' && v !== 'autres' && v !== 'autre maladie' && v !== 'problème spécifique')
    : [];
  if (autre && typeof autre === 'string' && autre.trim()) base.push(autre.trim());
  return base;
}

// ── SAISON ─────────────────────────────────────────────────
function getSaison() {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return 'Printemps';
  if (m >= 6 && m <= 8) return 'Été';
  if (m >= 9 && m <= 11) return 'Automne';
  return 'Hiver';
}

// ── SUPABASE — FOYER (table "user") ───────────────────────
function parseJourEnvoi(v) {
  if (Number.isInteger(v) && v >= 1 && v <= 7) return v;
  const n = parseInt(v);
  if (Number.isInteger(n) && n >= 1 && n <= 7) return n;
  return 1;
}

// Champs à ne poser qu'à la création du compte (INSERT ignoré sur conflit).
// Ne jamais écraser statut, plan, menu_envoye, jour_envoi ou source d'un compte existant.
function buildFoyerInsertBody(data, statut) {
  return {
    email:       data.email,
    statut,
    plan:        data.plan || 'waitlist',
    menu_envoye: false,
    jour_envoi:  parseJourEnvoi(data.jourEnvoi),
    source:      data.source ? String(data.source).slice(0, 50) : null,
  };
}

// Champs de préférences quiz — toujours mis à jour, jamais de données de compte.
function buildFoyerPatchBody(data) {
  return {
    rapport_envoye: true,
    equipement:     Array.isArray(data.equipement) ? data.equipement : [],
    temps_prep:     data.tempsPrep || null,
    courses_ou:     mergeAutre(data.coursesOu, null),
    attentes:       data.attentes && data.attentes.trim() ? data.attentes.trim() : null,
  };
}

async function saveFoyerToSupabase(data, statut) {
  const headers = {
    'Content-Type': 'application/json',
    'apikey':        process.env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
  };
  const baseUrl = `${process.env.SUPABASE_URL}/rest/v1/user`;

  // 1. INSERT → ignoré si l'email existe déjà (preserve statut, plan, menu_envoye, source)
  const insertRes = await fetch(`${baseUrl}?on_conflict=email`, {
    method: 'POST',
    headers: { ...headers, 'Prefer': 'return=minimal,resolution=ignore-duplicates' },
    body: JSON.stringify({ ...buildFoyerInsertBody(data, statut), ...buildFoyerPatchBody(data) }),
  });
  if (!insertRes.ok) {
    const errBody = await insertRes.text().catch(() => '');
    console.error('Erreur saveFoyerToSupabase INSERT:', insertRes.status, errBody);
  }

  // 2. PATCH → met à jour uniquement les préférences quiz (jamais statut, plan, menu_envoye…)
  const patchRes = await fetch(`${baseUrl}?email=eq.${encodeURIComponent(data.email)}`, {
    method: 'PATCH',
    headers: { ...headers, 'Prefer': 'return=minimal' },
    body: JSON.stringify(buildFoyerPatchBody(data)),
  });
  if (!patchRes.ok) {
    const errBody = await patchRes.text().catch(() => '');
    console.error('Erreur saveFoyerToSupabase PATCH:', patchRes.status, errBody);
  }
  return patchRes;
}

// ── SUPABASE — CHIEN (table "chien") ───────────────────────
async function getNextOrdreForEmail(email) {
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?user_email=eq.${encodeURIComponent(email)}&select=ordre&order=ordre.desc&limit=1`,
    {
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`
      }
    }
  );
  if (!res.ok) return 1;
  const rows = await res.json().catch(() => []);
  return rows.length ? (rows[0].ordre || 0) + 1 : 1;
}

// ── RACE — résolution côté serveur ────────────────────────────────────────
// Renvoie les noms canoniques (0–2) et signale les races non reconnues.
async function resoudreEtSignalerRace(data) {
  const saisie = data.race || '';
  const saisie2 = data.race2 || '';

  let racesReconnues;
  if (saisie2) {
    // Case "croisé" cochée dans le quiz (race2 non vide)
    let nomA, nomB;
    if (normaliserRaceRef(saisie).startsWith('crois')) {
      // "croisé" saisi dans q2, races dans q2b (et éventuellement race3)
      nomA = saisie2;
      nomB = data.race3 || '';
    } else {
      // races dans q2 et q2b (croisé sans le mot "croisé" en q2)
      nomA = saisie;
      nomB = saisie2;
    }
    const eA = chercherRace(nomA);
    const eB = nomB ? chercherRace(nomB) : null;
    racesReconnues = [...new Set([eA, eB].filter(Boolean).map(e => e.nom))];
    // Signaler race2 non reconnue (typo éventuelle)
    if (!chercherRace(saisie2)) {
      const n2 = normaliserRaceRef(saisie2);
      if (n2) await _signalerRaceNonReconnue(n2, saisie2, data.prenom).catch(() => {});
    }
  } else {
    const resolved = resolveRaces(saisie);
    racesReconnues = resolved !== null ? resolved : [];
    // Alerte H : race non reconnue
    if (resolved === null && saisie) {
      const saisieNorm = normaliserRaceRef(saisie);
      await _signalerRaceNonReconnue(saisieNorm, saisie, data.prenom).catch(() => {});
    }
  }
  return racesReconnues;
}

async function _signalerRaceNonReconnue(saisieNorm, saisieBrute, prenomChien) {
  const sbBase = process.env.SUPABASE_URL;
  const url = `${sbBase}/rest/v1/races_non_reconnues`;
  const sbHeaders = {
    'Content-Type': 'application/json',
    'apikey': process.env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
  };
  const now = new Date().toISOString();

  // INSERT — ignore si déjà présent, retourne la ligne si nouvelle
  const insertRes = await fetch(url, {
    method: 'POST',
    headers: { ...sbHeaders, 'Prefer': 'return=representation,resolution=ignore-duplicates' },
    body: JSON.stringify({
      saisie_normalisee: saisieNorm,
      saisie_brute: saisieBrute,
      nb_occurrences: 1,
      premiere_vue: now,
      derniere_vue: now,
    }),
  });
  const insertedRows = insertRes.ok ? await insertRes.json().catch(() => []) : [];
  const isNew = Array.isArray(insertedRows) && insertedRows.length > 0;

  if (!isNew) {
    // Saisie déjà connue → incrémenter via la fonction SQL
    await fetch(`${sbBase}/rest/v1/rpc/incrementer_race_non_reconnue`, {
      method: 'POST',
      headers: sbHeaders,
      body: JSON.stringify({ p_saisie_normalisee: saisieNorm, p_saisie_brute: saisieBrute }),
    });
    return;
  }

  // Nouvelle saisie → email
  const dateDisplay = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: CONTACT_EMAIL },
      to: [{ email: CONTACT_EMAIL }],
      subject: `Kyno — race non reconnue : ${saisieBrute}`,
      htmlContent: `<p>Race non reconnue : <strong>${saisieBrute}</strong> (chien ${prenomChien || '?'}, ${dateDisplay})</p>`,
    }),
  });
}

async function saveChienToSupabase(email, data, ordre, rapportHtml, racesReconnues) {
  const intolerances      = mergeAutre(data.intolerances, data.intolerancesAutre, ['aucune']);
  const sensibilites      = mergeAutre(data.tracasQuotidiens, null, ['aucun']);
  const comportementArr   = Array.isArray(data.comportement)
    ? data.comportement.filter(v => v && v !== 'aucun')
    : [];
  const maladies          = (Array.isArray(data.maladiesDiagnostiquees) ? data.maladiesDiagnostiquees : []).filter(m => m && String(m).trim());
  const objectifs         = mergeAutre(data.objectif, data.objectifAutre);
  const alimentation      = mergeAutre(data.alimentation, data.alimentationAutre);
  const traitements       = data.traitements && data.traitements.trim() ? data.traitements.trim() : null;
  const comportementTexte = comportementArr.length > 0 ? comportementArr.join(', ') : null;

  const statut = computeStatutChien(data, maladies, traitements);
  const body = {
    user_email:            email,
    prenom_chien:          data.prenom || null,
    race:                  data.race || null,
    poids:                 data.poids ? parseFloat(data.poids) : null,
    age:                   data.age || null,
    age_mois:              data.age_mois ? parseInt(data.age_mois, 10) : null,
    sexe:                  data.sexe || null,
    activite:              data.activite || null,
    allergies:             intolerances,
    aliments_exclus:       intolerances,
    raison_exclusion:      data.raison_exclusion || null,
    gestation:             data.gestation || null,
    sensibilites:          sensibilites,
    comportement:          comportementTexte,
    maladies,
    traitements,
    reactions_allergiques: data.reactionsAllergiques || null,
    reaction_statut:       data.reactionStatut || null,
    mode_alimentaire:      data.modeAlimentaire || null,
    alimentation_actuelle: alimentation,
    objectifs:             JSON.stringify(objectifs),
    statut_chien:          statut,
    date_reprise:          computeDateReprise(data, statut),
    ordre,
    actif:                 true,
    rapport_html:          rapportHtml || null,
    rapport_genere_le:     rapportHtml ? new Date().toISOString() : null,
    races_reconnues:       Array.isArray(racesReconnues) ? racesReconnues : undefined,
  };

  const response = await fetch(`${process.env.SUPABASE_URL}/rest/v1/chien`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': process.env.SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error('Erreur saveChienToSupabase:', response.status, errBody);
  }
  return response;
}

async function updateChienRapport(email, ordre, rapportHtml) {
  const response = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?user_email=eq.${encodeURIComponent(email)}&ordre=eq.${ordre}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        rapport_html: rapportHtml,
        rapport_genere_le: new Date().toISOString(),
      }),
    }
  );
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error('Erreur updateChienRapport:', response.status, errBody);
  }
}

// ── PROMPT RAPPORT ─────────────────────────────────────────
function buildRapportPrompt(data, saison, pm, besoin, racesReconnues) {

  const alimentation    = mergeAutre(data.alimentation, data.alimentationAutre);
  const intolerances    = mergeAutre(data.intolerances, data.intolerancesAutre, ['aucune']);
  const tracas          = mergeAutre(data.tracasQuotidiens, null, ['aucun']);
  const comportement    = Array.isArray(data.comportement) ? data.comportement.filter(v => v && v !== 'aucun') : [];
  const maladies        = Array.isArray(data.maladiesDiagnostiquees) ? data.maladiesDiagnostiquees : [];
  const objectifs       = mergeAutre(data.objectif, data.objectifAutre);
  const coursesOu       = mergeAutre(data.coursesOu, null);
  const reactionsAllerg = data.reactionsAllergiques || 'aucune';
  const traitements     = data.traitements || 'aucun';
  const attentes        = data.attentes || null;

  const nom = data.prenom || 'ton chien';

  const profilChien = {
    race:             data.race || '',
    races_reconnues:  Array.isArray(racesReconnues) ? racesReconnues : undefined,
    poids:            data.poids || null,
    age:              data.age || '',
    sexe:             data.sexe || '',
    comportement:     comportement.join(', '),
    sensibilites:     tracas,
    digestion:        null,
    allergies:        intolerances,
    maladies,
    traitements:      traitements !== 'aucun' ? traitements : '',
    objectifs,
    observations:     [],
  };
  const regles = reglesPourChien(profilChien, new Date());

  // Faits de race depuis le référentiel (jamais depuis la mémoire du modèle)
  const factsLignes = Array.isArray(racesReconnues) && racesReconnues.length > 0
    ? racesReconnues.map(factsRace).filter(Boolean)
    : [];
  const consignesMenu = regles.filter(r => r.consigneMenu).map(r => `  - ${r.consigneMenu}`).join('\n');
  const conseils = regles
    .filter(r => r.conseilProprietaire)
    .map(r => r.conseilProprietaire)
    .filter((v, i, a) => a.indexOf(v) === i);

  const besoinStr = besoin ? `**${besoin} kcal/jour**` : '(calculer depuis le poids)';

  const pronominChien = (data.sexe && data.sexe.toLowerCase().includes('femelle')) ? 'elle' : 'lui';

  // D.3 : « enveloppe énergétique » sans le mot « exacte »
  // D.4 : tournures neutres en genre pour le maître
  // D.5 : hiver uniquement si actif/extérieur (déjà géré par hiverBoost dans energie.js)
  // D.6 : pas d'allégations vagues (magnésium/vitamines B/DHA pour équilibre nerveux/cognitif)
  // D.7 : prédispositions de race uniquement depuis le référentiel et regles.js
  return `Tu es Kyno, expert en nutrition canine individualisée basé sur les références NRC 2006 et FEDIAF 2023. Ton ton est chaleureux, expert et direct. Tu tutoies le propriétaire et parles du chien par son prénom "${nom}". Tu ne donnes JAMAIS de quantités en grammes dans ce rapport — uniquement dans le menu séparé.
N'utilise jamais le mot « naturopathie ». Pour les bénéfices : « soutenir », « favoriser », « accompagner » — jamais « soigner », « guérir », « soulager », « prévenir la maladie », « anti-inflammatoire ». Si un symptôme dure (selles anormales > 48 h, vomissements répétés) : renvoie vers le vétérinaire. Pour les démangeaisons : ne pas alarmer ; si elles persistent après quelques semaines malgré les ajustements alimentaires, conseiller de consulter.
Toujours « aliment complémentaire » (jamais « complément alimentaire »).
N'utilise JAMAIS l'écriture inclusive du type « attentif(ve) » ni aucun accord genré pour désigner le propriétaire. Emploie des tournures neutres : « ${nom} a de la chance de t'avoir à ses côtés », « Observe ses mouvements… », « on te préviendra par email ». Jamais « attentif », « attentive », « reste attentif », « sois attentif », « impliqué », « impliquée », « prévenu », « prévenue », « sûr de toi », « sûre de toi ». Ne commence JAMAIS une phrase adressée au propriétaire par le prénom du chien (ex : « ${nom}, tu as là… ») — cela crée une confusion entre l'animal et son maître.
Pour la race, utilise TOUJOURS la dénomination au masculin : « Berger des Pyrénées femelle » et non « Bergère des Pyrénées ».
N'utilise AUCUN emoji dans le rapport ni dans l'encadré En bref.
Dans la section 3 (énergie), ne jamais écrire « exacte » pour les calories — formulation : « son enveloppe énergétique, calculée selon les formules NRC/FEDIAF ».
Section 8 (Alimentation et comportement) : pas d'allégations vagues du type « magnésium et vitamines B pour l'équilibre nerveux » ni « DHA pour le fonctionnement cognitif harmonieux » — rester sur des conseils concrets et observables. Ne jamais affirmer qu'une réduction des glucides ou des sucres réduit l'agitation ou améliore le comportement chez le chien : ce lien n'est pas établi scientifiquement.
Section 6 (Prédispositions de race) : utiliser UNIQUEMENT les faits fournis ci-dessous dans DONNÉES DE RACE. Ne pas inventer de poids standard, de gabarit ni de traits de caractère non fournis.
Exercice et repas : toujours rappeler qu'un effort intense est à éviter dans l'heure avant et l'heure après le repas — timing digestif uniquement, sans lien avec l'énergie ni le tempérament du chien.

## PROFIL DE ${nom.toUpperCase()}
- Prénom : ${nom}
- Race : ${data.race2
    ? (normaliserRaceRef(data.race || '').startsWith('crois')
        ? `croisé ${data.race2}${data.race3 ? ' × ' + data.race3 : ''}`
        : `${data.race} × ${data.race2} (croisé)`)
    : (data.race || 'non renseigné')}
- Âge : ${data.age || 'non renseigné'}
- Poids : ${data.poids ? data.poids + ' kg' : 'non renseigné'}
- Poids métabolique : ${pm} kg PM
- Sexe / Statut : ${data.sexe || 'non renseigné'}
- Niveau d'activité : ${data.activite || 'non renseigné'}
- Saison actuelle : ${saison}

## SANTÉ
- Alimentation actuelle : ${alimentation.length > 0 ? alimentation.join(', ') : 'non renseigné'}
- Maladies diagnostiquées : ${maladies.length > 0 ? maladies.join(', ') : 'aucune'}
- Traitements en cours : ${traitements}
- Petits tracas quotidiens : ${tracas.length > 0 ? tracas.join(', ') : 'aucun'}
- Réactions allergiques : ${reactionsAllerg}${data.reactionStatut ? ' (' + data.reactionStatut + ')' : ''}
- Intolérances alimentaires : ${intolerances.length > 0 ? intolerances.join(', ') : 'aucune'}
- Comportement alimentaire / caractère : ${comportement.length > 0 ? comportement.join(', ') : 'non renseigné'}

## PROJET
- Mode souhaité : ${data.modeAlimentaire || 'non renseigné'}
- Budget : ${data.budget || 'non renseigné'}
- Équipement disponible : ${Array.isArray(data.equipement) && data.equipement.length > 0 ? data.equipement.join(', ') : 'non renseigné'}
- Temps de préparation : ${data.tempsPrep || 'non renseigné'}
- Lieux de courses : ${coursesOu.length > 0 ? coursesOu.join(', ') : 'non renseigné'}
- Objectif(s) : ${objectifs.length > 0 ? objectifs.join(', ') : 'non renseigné'}
- Attentes libres : ${attentes || 'aucune'}

## BESOIN ÉNERGÉTIQUE — VALEUR FIXE
⚠️ CONSIGNE IMPÉRATIVE : le besoin journalier de ${nom} est ${besoinStr}. Cette valeur est calculée par le moteur de Kyno (RER × coefficient activité/statut, NRC 2006). Tu DOIS afficher EXACTEMENT cette valeur dans la section 3. NE LA RECALCULE PAS depuis le poids brut — le calcul est déjà fait.
Pour la carte calories dans l'encadré En bref, formule exacte : « ${besoin ? besoin + ' kcal/jour, son repère quotidien' : '[X] kcal/jour, son repère quotidien'} » — jamais « pas un de plus ».

## DONNÉES DE RACE (référentiel Kyno — fourchette indicative, jamais un standard)
${factsLignes.length > 0 ? factsLignes.join('\n') : '(race non reconnue dans le référentiel — ne pas inventer de poids ni de gabarit)'}
⚠️ Si le poids de ${nom} est nettement en dehors de cette fourchette : NE PAS conclure à un surpoids ni à une sous-alimentation sur cette seule base. Dire avec tact que ce poids est inhabituel pour la race (possible croisement ou variante de format) et conseiller de faire évaluer la silhouette par le vétérinaire. Ne jamais écrire « priorité absolue à la perte de poids » ni proposer d'objectif de perte sans que le propriétaire l'ait expressément demandé.

## AJUSTEMENTS NUTRITIONNELS POUR ${nom.toUpperCase()}
${consignesMenu || '(aucun ajustement spécifique)'}

## CONSEILS AU PROPRIÉTAIRE
${conseils.length > 0 ? conseils.map(c => `  - ${c}`).join('\n') : '(aucun conseil spécifique)'}

${complementsPromptSection(choisirComplements(data))}
Pour les oméga-3 : recommande UNIQUEMENT l'huile de poisson ou l'huile de microalgues — elles apportent EPA et DHA directement utilisables par le chien. Ne jamais recommander d'huile végétale (colza, lin, chanvre) comme source d'oméga-3 : l'ALA est mal converti chez le chien.

## ALIMENTS INTERDITS
Raisin, oignon/ail/poireau, chocolat, xylitol, os cuits (risque d'éclats et de perforation digestive), avocat, macadamia.
⚠️ Ne jamais conseiller ni mentionner les os crus — ils sont hors scope de ce rapport.${intolerances.length > 0 ? `\nIntolérances à éviter absolument : ${intolerances.join(', ')}.` : ''}${traitements !== 'aucun' ? `\nTraitements en cours (${traitements}) : ne modifie aucune recommandation alimentaire en raison de ce traitement. Toutes les recommandations sont celles d'un chien d'entretien standard. Renvoie au vétérinaire pour tout ajustement lié à un traitement médical.` : ''}${maladies.length > 0 ? `\nMaladies diagnostiquées (${maladies.join(', ')}) : ne modifie aucun calcul ni aucune recommandation alimentaire en raison de cette maladie. Toutes les recommandations sont celles d'un chien d'entretien standard. Renvoie au vétérinaire.` : ''}

## FORMAT DU RAPPORT (900-1200 mots, titres ## en français)

⚠️ Chaque section ## doit contenir au moins un paragraphe de texte. Ne jamais laisser un titre ## sans contenu.
N'utilise JAMAIS la syntaxe blockquote markdown ("> " en début de ligne) : écris directement le texte sans ce préfixe.

12 sections obligatoires — prénom ${nom} dans les titres :

**## 1. [Titre personnalisé et accrocheur pour ${nom}]**
Un titre court et chaleureux incluant le prénom.

**## 2. Son profil en un coup d'œil**
Portrait narratif de ${nom} en 3-5 lignes : race, âge, caractère, mode de vie. Rend le propriétaire fier.

**## 3. Son énergie : combien il lui faut**
Affiche EXACTEMENT ${besoinStr} (valeur fixe — ne recalcule pas). Explique simplement ce que ça signifie au quotidien, sans grammes.

**## 4. Ce que l'alimentation peut améliorer pour ${pronominChien}**
Leviers positifs liés au profil de ${nom} (alimentation actuelle : ${alimentation.join(', ') || 'non renseignée'}). Pas de critique des croquettes ni des marques, pas de mention de « sous-produits », pas d'affirmation générale sur leurs carences. Uniquement des axes d'amélioration concrets et positifs.

**## 5. Ses besoins spécifiques**
Ajustements nutritionnels liés à son profil précis (d'après les consignes ci-dessus).

**## 6. Points de vigilance liés à sa race**
Points spécifiques à la race (${data.race || 'non renseignée'}) : prédispositions, sensibilités, recommandations.

**## 7. Ajustement de saison**
Adaptations concrètes à la saison actuelle : ${saison}.

**## 8. Alimentation et comportement**
Lien entre ${comportement.length > 0 ? comportement.join(', ') : 'le comportement alimentaire'} et la nutrition. Conseils pratiques.

**## 9. Compléments prioritaires**
Cite uniquement les compléments de la liste COMPLÉMENTS AUTORISÉS fournie ci-dessus. Si la liste est vide, dis clairement que ce profil n'en nécessite aucun. Pas de dose chiffrée dans ce rapport. Pour le CMV (Vit'i5) si indiqué : écris exactement "Kyno indique dans chaque menu la quantité de Vit'i5 adaptée à sa ration, selon la notice du fabricant." — ne donne pas de grammes ni de ml ici.

**## 10. Aliments interdits**
Liste claire des aliments à bannir absolument. Rappel des aliments à exclure propres à ${nom}.

**## 11. Ce que tu pourras observer**
⚠️ FORMULATION PRUDENTE OBLIGATOIRE : utilise "souvent", "chez beaucoup de chiens", "peut aider à", "on observe fréquemment". N'écris JAMAIS "effets documentés", JAMAIS de promesse ou garantie. Ce sont des observations fréquentes, pas des certitudes.

**## 12. À retenir**
${isPreLaunch()
    ? 'Invite à découvrir l\'espace Kyno pour consulter ce rapport complet. Les places fondateurs ouvrent le 4 janvier 2027 : précise que le propriétaire sera prévenu par email dès l\'ouverture. Ne promets PAS de menu immédiat. Ne répète PAS de mise en garde vétérinaire ici (elle figure déjà dans le pied de l\'email).'
    : 'Renvoie vers l\'espace Kyno pour découvrir le menu personnalisé de la semaine. Ne répète PAS de mise en garde vétérinaire ici (elle figure déjà dans le pied de l\'email).'}`;
}

// ── CONVERSION MARKDOWN → HTML ─────────────────────────────
function applyInline(text) {
  return text.replace(/\*\*(.*?)\*\*/g, '<strong style="color:#451A36;font-weight:700;">$1</strong>');
}

function rapportMarkdownToHtml(md) {
  if (!md) return '';
  return md.split(/\n\n+/).map(block => {
    block = block.trim();
    if (!block) return '';
    const h2m = block.match(/^##\s+(.+)$/);
    if (h2m) return `<h2 style="font-size:18px;font-weight:700;color:#451A36;margin:22px 0 8px;font-family:Arial,Helvetica,sans-serif;">${applyInline(h2m[1])}</h2>`;
    const h3m = block.match(/^###\s+(.+)$/);
    if (h3m) return `<h3 style="font-size:16px;font-weight:700;color:#451A36;margin:16px 0 6px;font-family:Arial,Helvetica,sans-serif;">${applyInline(h3m[1])}</h3>`;
    if (/^---+$/.test(block)) return '<hr style="border:none;border-top:2px solid #E8DCC6;margin:18px 0;">';
    if (/^[-*] /.test(block)) {
      const items = block.split('\n').filter(l => /^[-*] /.test(l.trim())).map(l => l.replace(/^[-*] /, '').trim());
      return '<ul style="margin:0 0 14px;padding-left:22px;">' + items.map(i => `<li style="margin-bottom:4px;line-height:1.6;">${applyInline(i)}</li>`).join('') + '</ul>';
    }
    if (/^\d+\. /.test(block)) {
      const items = block.split('\n').filter(l => /^\d+\. /.test(l.trim())).map(l => l.replace(/^\d+\. /, '').trim());
      return '<ol style="margin:0 0 14px;padding-left:22px;">' + items.map(i => `<li style="margin-bottom:4px;line-height:1.6;">${applyInline(i)}</li>`).join('') + '</ol>';
    }
    if (/^>/.test(block)) {
      const content = block.replace(/^>\s?/gm, '').trim();
      return `<p style="margin:0 0 14px;padding-left:12px;border-left:3px solid #E8DCC6;color:#6E4A63;font-style:italic;line-height:1.6;font-family:Arial,Helvetica,sans-serif;">${applyInline(content.replace(/\n/g, '<br>'))}</p>`;
    }
    return `<p style="margin:0 0 14px;line-height:1.6;font-family:Arial,Helvetica,sans-serif;">${applyInline(block.replace(/\n/g, '<br>'))}</p>`;
  }).join('');
}

function buildEnBrefHtml(enBref) {
  if (!enBref.length) return '';
  const items = enBref.map(pt =>
    `<li style="margin-bottom:8px;line-height:1.5;"><strong>${htmlEsc(pt.titre)}</strong> — ${htmlEsc(pt.texte)}</li>`
  ).join('');
  return `<p style="margin:0 0 8px;font-weight:700;font-size:16px;color:#451A36;font-family:Arial,Helvetica,sans-serif;">En bref</p><ul style="background:#DDF3F1;border:2px solid #E8DCC6;border-radius:12px;padding:12px 12px 12px 32px;margin:0 0 24px;list-style-type:disc;">${items}</ul>`;
}

// ── JWT — email vérifié depuis le header Authorization ─────
function getEmailFromJwt(authHeader) {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
    return payload.email || null;
  } catch {
    return null;
  }
}

// ── APPEL IA RAPPORT (avec log de durée) ──────────────────
async function appellerRapportIA(systemPrompt) {
  const t1 = Date.now();
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: MODELE_CLAUDE,
      max_tokens: 8192,
      tools: [TOOL_RAPPORT],
      tool_choice: { type: 'tool', name: 'rapport_nutritionnel' },
      system: systemPrompt,
      messages: [{ role: 'user', content: `Génère le rapport nutritionnel complet et l'encadré "En bref".` }]
    })
  });
  if (!r.ok) { const e = await r.json(); throw new Error(e.error?.message || 'Erreur API Anthropic'); }
  const result = await r.json();
  console.log('[generate] IA durée:', Date.now() - t1, 'ms — stop_reason:', result.stop_reason, '— usage:', JSON.stringify(result.usage));
  return result.content.find(b => b.type === 'tool_use')?.input || {};
}

// ── GÉNÉRATION + ENVOI ─────────────────────────────────────
async function generateAndSend(data, baseUrl) {
  const t0 = Date.now();
  const saison = getSaison();
  const racesReconnues = await resoudreEtSignalerRace(data);
  const pm = data.poids ? Math.pow(parseFloat(data.poids), 0.75).toFixed(2) : 'à calculer';
  const hiverBoost = reglesPourChien(
    { activite: data.activite, environnement: data.environnement || '' },
    new Date()
  ).some(r => r.id === 'saison-hiver');
  const besoin = besoinKcalJour({
    poids:      data.poids,
    age:        data.age,
    sexe:       data.sexe,
    activite:   data.activite,
    objectifs:  mergeAutre(data.objectif, data.objectifAutre),
    poids_ideal: null,
  }, { hiverBoost });

  const systemPrompt = buildRapportPrompt(data, saison, pm, besoin, racesReconnues);
  let toolInput = await appellerRapportIA(systemPrompt);
  let rapportMarkdown = filtrerVocabInterdit(filtrerComplementsRetires(neutraliserGenre(stripEmojis(toolInput.rapport_markdown || ''), data.prenom)));
  if (detecterSectionsVides(rapportMarkdown)) {
    console.warn('[generate] sections vides détectées (ajoutChien) — régénération');
    const toolInput2 = await appellerRapportIA(systemPrompt);
    const md2 = filtrerVocabInterdit(filtrerComplementsRetires(neutraliserGenre(stripEmojis(toolInput2.rapport_markdown || ''), data.prenom)));
    if (!detecterSectionsVides(md2)) { toolInput = toolInput2; rapportMarkdown = md2; }
  }
  const enBref = Array.isArray(toolInput.en_bref)
    ? toolInput.en_bref.map(pt => ({ titre: stripEmojis(pt.titre), texte: stripEmojis(pt.texte) }))
    : [];
  const rapportHtml = sanitizeRapportHtml(buildEnBrefHtml(enBref) + rapportMarkdownToHtml(rapportMarkdown));

  const prenomChien = data.prenom;
  const statut = data.plan === 'beta' ? 'beta' : 'waitlist';
  const ajoutChien = data.ajoutChien === true;

  const ordre = data.email ? await getNextOrdreForEmail(data.email) : 1;

  await Promise.all([
    data.email ? sendEmailRapport(data.email, prenomChien, rapportMarkdown, data, enBref, baseUrl) : Promise.resolve(),
    data.email ? saveChienToSupabase(data.email, data, ordre, rapportHtml, racesReconnues) : Promise.resolve(),
    (!ajoutChien && data.email) ? saveFoyerToSupabase(data, statut) : Promise.resolve(),
  ]);

  console.log('[generate] durée totale (ajoutChien):', Date.now() - t0, 'ms — prenom:', data.prenom, '— race:', data.race);
}

// ── GÉNÉRATION rapport seul (quiz principal — user+chien déjà sauvegardés) ──
async function generateRapportAndSend(data, ordre, baseUrl) {
  const t0 = Date.now();
  const saison = getSaison();
  const racesReconnues = await resoudreEtSignalerRace(data);
  const pm = data.poids ? Math.pow(parseFloat(data.poids), 0.75).toFixed(2) : 'à calculer';
  const hiverBoost = reglesPourChien(
    { activite: data.activite, environnement: data.environnement || '' },
    new Date()
  ).some(r => r.id === 'saison-hiver');
  const besoin = besoinKcalJour({
    poids:      data.poids,
    age:        data.age,
    sexe:       data.sexe,
    activite:   data.activite,
    objectifs:  mergeAutre(data.objectif, data.objectifAutre),
    poids_ideal: null,
  }, { hiverBoost });

  const systemPrompt = buildRapportPrompt(data, saison, pm, besoin, racesReconnues);
  let toolInput = await appellerRapportIA(systemPrompt);
  let rapportMarkdown = filtrerVocabInterdit(filtrerComplementsRetires(neutraliserGenre(stripEmojis(toolInput.rapport_markdown || ''), data.prenom)));
  if (detecterSectionsVides(rapportMarkdown)) {
    console.warn('[generate] sections vides détectées (quiz) — régénération');
    const toolInput2 = await appellerRapportIA(systemPrompt);
    const md2 = filtrerVocabInterdit(filtrerComplementsRetires(neutraliserGenre(stripEmojis(toolInput2.rapport_markdown || ''), data.prenom)));
    if (!detecterSectionsVides(md2)) { toolInput = toolInput2; rapportMarkdown = md2; }
  }
  const enBref = Array.isArray(toolInput.en_bref)
    ? toolInput.en_bref.map(pt => ({ titre: stripEmojis(pt.titre), texte: stripEmojis(pt.texte) }))
    : [];
  const rapportHtml = sanitizeRapportHtml(buildEnBrefHtml(enBref) + rapportMarkdownToHtml(rapportMarkdown));

  await Promise.all([
    data.email ? updateChienRapport(data.email, ordre, rapportHtml) : Promise.resolve(),
    data.email ? sendEmailRapport(data.email, data.prenom, rapportMarkdown, data, enBref, baseUrl) : Promise.resolve(),
  ]);

  console.log('[generate] durée totale (quiz):', Date.now() - t0, 'ms — prenom:', data.prenom, '— race:', data.race);
}

// ── ALERTE EMAIL EN CAS D'ÉCHEC BACKGROUND ────────────────
async function sendAlertEmail(prenom, race) {
  const alertDest = process.env.ALERT_EMAIL;
  if (!alertDest) {
    console.warn('[generate] ALERT_EMAIL non défini — alerte email non envoyée');
    return;
  }
  const alertRes = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: alertDest },
      to: [{ email: alertDest, name: 'Coline' }],
      subject: `Kyno — génération échouée : ${prenom}`,
      htmlContent: `<p>La génération du rapport pour <strong>${prenom}</strong> (${race}) a échoué côté serveur.</p><p>Le profil n'a pas reçu son rapport. Consulte les logs Vercel pour le détail, puis relance manuellement si nécessaire.</p>`
    })
  }).catch(e => { console.error('[generate] alerte send exception:', e.message); return null; });
  if (alertRes && !alertRes.ok) {
    const body = await alertRes.text().catch(() => '');
    console.error('[generate] alerte send erreur:', alertRes.status, body.slice(0, 100));
  }
}

// ── RATE LIMITING ──────────────────────────────────────────
async function verifierRateLimit(email, ip) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) return { ok: true };
  const sbHeaders = {
    'apikey': process.env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
  };
  const maintenant = new Date();
  const ilYaUneHeure = new Date(maintenant - 60 * 60 * 1000).toISOString();
  const ilYaUnJour   = new Date(maintenant - 24 * 60 * 60 * 1000).toISOString();
  try {
    const [resIp, resEmail] = await Promise.all([
      ip ? fetch(
        `${process.env.SUPABASE_URL}/rest/v1/rate_limit_logs?ip=eq.${encodeURIComponent(ip)}&action=eq.generate&created_at=gt.${encodeURIComponent(ilYaUneHeure)}&select=id`,
        { headers: sbHeaders }
      ) : Promise.resolve(null),
      email ? fetch(
        `${process.env.SUPABASE_URL}/rest/v1/rate_limit_logs?email=eq.${encodeURIComponent(email)}&action=eq.generate&created_at=gt.${encodeURIComponent(ilYaUnJour)}&select=id`,
        { headers: sbHeaders }
      ) : Promise.resolve(null),
    ]);
    if (ip && resIp) {
      const dataIp = resIp.ok ? await resIp.json().catch(() => []) : [];
      if (Array.isArray(dataIp) && dataIp.length >= 5) return { ok: false, raison: 'ip' };
    }
    if (email && resEmail) {
      const dataEmail = resEmail.ok ? await resEmail.json().catch(() => []) : [];
      if (Array.isArray(dataEmail) && dataEmail.length >= 3) return { ok: false, raison: 'email' };
    }
    await fetch(`${process.env.SUPABASE_URL}/rest/v1/rate_limit_logs`, {
      method: 'POST',
      headers: { ...sbHeaders, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify({ email: email || null, ip: ip || null, action: 'generate' }),
    });
    return { ok: true };
  } catch (e) {
    console.warn('[generate] rate limit check:', e.message);
    return { ok: true };
  }
}

// ── HANDLER PRINCIPAL ──────────────────────────────────────
async function handler(req, res) {

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  const data = req.body;
  const baseUrl = reqBaseUrl(req);

  // Validation — retourne l'erreur immédiatement (pas de waitUntil)
  if (!data.prenom || !data.race) {
    return res.status(400).json({ error: 'Données incomplètes — prénom et race requis' });
  }

  // Majuscule initiale partout — avant toute sauvegarde ou génération
  data.prenom = capitalize(data.prenom);

  // Pour ajoutChien, l'email doit venir du JWT — jamais du corps de la requête.
  if (data.ajoutChien === true) {
    if (await isPreouverture(req)) {
      return res.status(403).json({ error: 'Ouverture le 4 janvier', redirect: '/bientot.html' });
    }
    const jwtEmail = getEmailFromJwt(req.headers['authorization']);
    if (!jwtEmail) return res.status(401).json({ error: 'Authentification requise pour ajouter un chien' });
    data.email = jwtEmail;

    // Flux ajout chien : synchrone — le front attend la fin avant de rediriger vers l'espace client
    try {
      await generateAndSend(data, baseUrl);
      return res.status(200).json({ success: true, prenom: data.prenom });
    } catch (error) {
      console.error('Erreur generate.js (ajoutChien):', error);
      return res.status(500).json({ error: 'Erreur serveur', message: error.message });
    }
  }

  // Flux quiz principal : sauvegarder user+chien AVANT de répondre, générer en arrière-plan

  // Limitation des abus (IP : 5/h, email : 3/j)
  const ipBrute = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || null;
  const rl = await verifierRateLimit(data.email || null, ipBrute);
  if (!rl.ok) {
    const msg = rl.raison === 'email'
      ? 'Limite atteinte : 3 rapports maximum par jour pour cette adresse email.'
      : 'Limite atteinte : 5 rapports maximum par heure depuis cette adresse IP.';
    return res.status(429).json({ error: msg, rate_limited: true });
  }

  const statut = data.plan === 'beta' ? 'beta' : 'waitlist';
  const ordre = data.email ? await getNextOrdreForEmail(data.email) : 1;
  if (data.email) {
    await Promise.all([
      saveFoyerToSupabase(data, statut),
      saveChienToSupabase(data.email, data, ordre, null),
    ]);
  }

  const redirectApresQuiz = (await isPreouverture(req)) ? '/bientot.html' : null;
  res.status(200).json({ success: true, prenom: data.prenom, ...(redirectApresQuiz ? { redirect: redirectApresQuiz } : {}) });

  waitUntil(
    generateRapportAndSend(data, ordre, baseUrl).catch(async (error) => {
      console.error('[generate] échec waitUntil:', {
        profil: `${data.prenom}/${data.race}`,
        err: error.message,
        stack: error.stack ? error.stack.slice(0, 400) : null
      });
      await sendAlertEmail(data.prenom, data.race);
    })
  );
};

// ── EMAIL RAPPORT ──────────────────────────────────────────
async function sendEmailRapport(email, prenom, rapport, data, enBref, baseUrl) {
  prenom = capitalize(prenom);
  const saison = getSaison();
  const pm = data.poids ? Math.pow(parseFloat(data.poids), 0.75).toFixed(2) : null;
  const siteBase = baseUrl || SITE_URL;

  const htmlRapport = sanitizeRapportHtml(rapportMarkdownToHtml(rapport));

  // Créer un jeton de connexion en un clic (valable 7 jours, usage unique)
  let accessUrl = `${siteBase}/acces.html?email=${encodeURIComponent(email)}`; // repli
  try {
    const { raw, hash, expire_le } = genererJeton();
    const sbRes = await fetch(`${process.env.SUPABASE_URL}/rest/v1/connexion_jetons`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': process.env.SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({ email, hash, expire_le }),
    });
    if (sbRes.ok) {
      accessUrl = `${siteBase}/connexion.html?t=${raw}`;
    } else {
      console.error('[generate] stockage jeton connexion:', sbRes.status);
    }
  } catch (e) {
    console.error('[generate] creation jeton connexion:', e.message);
  }

  const emailRes = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: CONTACT_EMAIL },
      to: [{ email }],
      subject: `Le rapport nutritionnel de ${prenom} est prêt`,
      htmlContent: buildEmailHtml(prenom, htmlRapport, accessUrl, data, enBref || []),
      trackClicks: false,
    })
  });
  if (!emailRes.ok) {
    const errBody = await emailRes.text().catch(() => '');
    throw new Error(`Brevo rapport ${emailRes.status}: ${errBody}`);
  }
}

// ── TEMPLATE EMAIL ─────────────────────────────────────────
function htmlEsc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function buildEmailHtml(prenom, htmlContent, accessUrl, data = {}, enBref = []) {
  const enBrefHtml = enBref.length ? `
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border:3px solid #451A36;border-radius:16px;overflow:hidden;">
          <tr><td style="background:#DDF3F1;padding:12px 16px;font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:15px;color:#451A36;">
            En bref
          </td></tr>
          ${enBref.map(pt => `<tr><td style="padding:0;border-top:2px solid #E8DCC6;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="padding:10px 16px;vertical-align:top;">
                <div style="font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:13px;color:#451A36;margin-bottom:2px;">${htmlEsc(pt.titre)}</div>
                <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#451A36;line-height:1.5;">${htmlEsc(pt.texte)}</div>
              </td>
            </tr></table>
          </td></tr>`).join('')}
        </table>` : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#FFF4E0;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF4E0;padding:32px 16px;">
  <tr><td align="center">
  <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#FFFFFF;border:3px solid #451A36;border-radius:20px;overflow:hidden;">

    <tr>
      <td style="padding:0;line-height:0;font-size:0;border-bottom:4px solid #451A36;">
        <img src="${EMAIL_ASSETS_URL}/email-entete-rapport.png" width="600" height="150" alt="Kyno" style="display:block;width:100%;max-width:600px;">
      </td>
    </tr>

    <tr>
      <td style="padding:30px 32px 26px;">
        <h1 style="margin:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:1.25;font-weight:700;color:#451A36;">
          Le rapport nutritionnel de <span style="display:inline-block;background:#F27A9B;border:3px solid #451A36;border-radius:10px;padding:0 8px 2px;">${prenom}</span>
        </h1>
        ${enBrefHtml}
        <div style="font-size:15px;line-height:1.6;color:#451A36;font-family:Arial,Helvetica,sans-serif;">
          ${htmlContent}
        </div>
        ${process.env.MODE_PREOUVERTURE === '1'
          ? `<p style="font-size:15px;line-height:1.6;color:#451A36;font-family:Arial,Helvetica,sans-serif;margin:24px 0 20px;">Rendez-vous le 4&nbsp;janvier&nbsp;: on te pr&eacute;vient d&egrave;s l&apos;ouverture des places fondateurs.</p>`
          : `<table cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 20px;"><tr><td bgcolor="#E5432F" style="border-radius:999px;border:3px solid #451A36;"><a href="${accessUrl}" style="display:inline-block;padding:14px 26px;color:#FFF4E0;font-family:Arial,Helvetica,sans-serif;font-size:17px;font-weight:700;text-decoration:none;white-space:nowrap;">Acc&eacute;der &agrave; mon espace Kyno</a></td></tr></table>`
        }
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="background:#FCEBC4;border:2px solid #451A36;border-radius:14px;padding:12px 14px;font-size:13px;line-height:1.5;color:#451A36;font-family:Arial,Helvetica,sans-serif;">
              Kyno est un outil &eacute;ducatif et ne remplace pas un avis v&eacute;t&eacute;rinaire. En cas de pathologie ou de traitement en cours, consulte ton v&eacute;t&eacute;rinaire avant tout changement alimentaire.
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <tr>
      <td style="background:#FFF4E0;border-top:3px solid #E8DCC6;padding:16px 32px;font-size:13px;line-height:1.6;color:#6E4A63;font-family:Arial,Helvetica,sans-serif;">
        Kyno &middot; nutrition canine individualis&eacute;e &middot; Lyon, France<br>
        Une question&nbsp;? &Eacute;cris-nous &agrave; <a href="mailto:${CONTACT_EMAIL}" style="color:#451A36;text-decoration:none;">${CONTACT_EMAIL}</a>.
      </td>
    </tr>

  </table>
  </td></tr>
</table>
</body>
</html>`;
}

module.exports = handler;
module.exports.buildFoyerInsertBody         = buildFoyerInsertBody;
module.exports.buildFoyerPatchBody          = buildFoyerPatchBody;
module.exports._signalerRaceNonReconnue     = _signalerRaceNonReconnue;
module.exports.buildRapportPrompt           = buildRapportPrompt;
module.exports.detecterSectionsVides        = detecterSectionsVides;
module.exports.neutraliserGenre             = neutraliserGenre;
