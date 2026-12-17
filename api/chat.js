// api/chat.js — v4 multi-chiens
// chien_id obligatoire (fallback auto si absent jusqu'à la Phase 3 espace-client).
// chat_history et observations lus/écrits sur la table `chien`.
// Vérification d'appartenance par JWT (ou email body en fallback).

const { getSaison, buildEmailMenuHtml }  = require('./_lib/menuGen');
const { reglesPourChien }              = require('./_lib/regles');
const { choisirComplements, complementsPromptSection } = require('./_lib/complements');
const { filtrerVocabInterdit }         = require('./_lib/sanitize-rapport');
const { genererMenuFoyer }               = require('./_lib/genererMenuChien');
const { MODELE_CLAUDE }                  = require('./_lib/modele');
const { enregistrerMenuChien }           = require('./_lib/enregistrerMenuChien');
const { buildChienPatch }              = require('./_lib/chatPatch');
const { lireObjectifs }                = require('./_lib/objectifs');

const CONTACT_EMAIL = process.env.CONTACT_EMAIL || 'bonjour@monkyno.fr';
const { isPreouverture } = require('./_lib/preouverture');

const CHAT_TOOL = {
  name: 'kyno_chat_response',
  description: 'Réponse structurée du chat Kyno',
  input_schema: {
    type: 'object',
    properties: {
      reply: {
        type: 'string',
        description: 'Réponse au propriétaire, en texte naturel. **texte** pour le gras. Pas d\'emoji ni tiret cadratin.',
      },
      updates: {
        type: 'object',
        description: 'Champs confirmés à mettre à jour. Vide {} si rien ne change.',
        properties: {
          poids:                { type: 'number' },
          poids_ideal:          { type: 'number' },
          allergies:            { type: 'array', items: { type: 'string' }, description: 'Nouvelles allergies SEULEMENT' },
          sensibilites:         { type: 'array', items: { type: 'string' } },
          objectifs:            { type: 'array', items: { type: 'string' } },
          activite:             { type: 'string' },
          comportement:         { type: 'string' },
          antecedents:          { type: 'string' },
          score_sante:          { type: 'number' },
          digestion:            { type: 'string', description: 'Exactement l\'un de : "Selles normales", "Selles molles", "Diarrhée", "Constipation", "Transit irrégulier"' },
          maladies:             { type: 'array', items: { type: 'string' } },
          traitements:          { type: 'string' },
          reaction_statut:      { type: 'string' },
          mode_alimentaire:     { type: 'string' },
          reactions_allergiques:{ type: 'string' },
        },
      },
      observations: {
        type: 'array',
        items: {
          type: 'object',
          properties: { texte: { type: 'string' } },
          required: ['texte'],
        },
        description: 'Observations informelles non confirmées sur l\'état du chien. [] si aucune.',
      },
      generer_menu: {
        type: 'boolean',
        description: 'true si génération de menu demandée ou déclenchée par les règles.',
      },
    },
    required: ['reply', 'updates', 'observations', 'generer_menu'],
  },
};
const { droits: lireDroits, computeLimiteChat, lireOffre } = require('./_lib/offre');

module.exports = async function handler(req, res) {

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });

  if (await isPreouverture(req)) {
    return res.status(403).json({ error: 'Ouverture le 4 janvier', redirect: '/bientot.html' });
  }

  try {
    const { messages, profile, email, chien_id } = req.body;
    if (!messages || !profile) return res.status(400).json({ error: 'Données incomplètes' });

    // ── Vérification d'identité JWT ──────────────────────────────────────────
    const jwtEmail = getEmailFromJwt(req.headers['authorization']);
    const authedEmail = jwtEmail || email;
    if (!authedEmail) return res.status(401).json({ error: 'Authentification requise' });

    // ── Résolution du chien_id ───────────────────────────────────────────────
    let chienId = chien_id;
    if (!chienId && authedEmail) {
      // Fallback Phase 2 → 3 : premier chien actif du foyer
      const fallback = await fetch(
        `${process.env.SUPABASE_URL}/rest/v1/chien?user_email=eq.${encodeURIComponent(authedEmail)}&actif=eq.true&order=ordre.asc&limit=1&select=id`,
        { headers: supabaseHeaders() }
      );
      if (fallback.ok) {
        const rows = await fallback.json().catch(() => []);
        if (rows.length) chienId = rows[0].id;
      }
    }
    if (!chienId) return res.status(400).json({ error: 'chien_id manquant' });

    // ── Vérification d'appartenance + données limite ────────────────────────
    const [chienData, offre] = await Promise.all([
      getChienIfOwned(chienId, authedEmail),
      lireOffre(req.headers['authorization']),
    ]);
    if (!chienData) return res.status(403).json({ error: 'Accès interdit à ce chien' });

    // ── Limite de messages par chien par jour (minuit heure de Paris) ────────
    const today     = todayParis();
    const msgCount  = chienData.msg_count_date === today ? (chienData.msg_count || 0) : 0;
    const limite    = computeLimiteChat(offre);
    const prenomChien = chienData.prenom_chien || 'ton chien';
    if (msgCount >= limite) {
      return res.status(200).json({
        success: true,
        reply: `Tu as posé tes ${limite} questions du jour pour ${prenomChien}. On se retrouve demain !`,
        menuGenere: false,
        limitAtteinte: true,
      });
    }

    // ── Contexte chat ────────────────────────────────────────────────────────
    const saison = getSaison();
    const pm  = profile.poids ? Math.pow(profile.poids, 0.75).toFixed(2) : 'inconnu';
    const nom = profile.prenom_chien || profile.prenom || 'ton chien';

    // Variation de poids vs pesée précédente
    const histSorted = Array.isArray(profile.poids_historique)
      ? [...profile.poids_historique].sort((a, b) => a.label.localeCompare(b.label))
      : [];
    const prevEntry = histSorted.length > 0 ? histSorted[histSorted.length - 1] : null;
    const variationPct = prevEntry && profile.poids && prevEntry.poids
      ? ((profile.poids - prevEntry.poids) / prevEntry.poids * 100)
      : null;
    const variationStr = variationPct !== null
      ? ` — variation : ${variationPct > 0 ? '+' : ''}${variationPct.toFixed(1)} % vs ${prevEntry.poids} kg le ${prevEntry.label}`
      : '';
    const poidsIdeal = profile.poids_ideal || profile.poids_forme || null;

    const sexe      = (profile.sexe || '').toLowerCase();
    const estFemelle = sexe.includes('femelle');
    const allergies  = Array.isArray(profile.allergies) ? profile.allergies : [];
    const objectifsStr = lireObjectifs(profile.objectifs).join(', ') || 'non renseignés';

    const recettesActuelles = Array.isArray(profile.recettes) && profile.recettes.length > 0
      ? profile.recettes.map(r => `- ${r.moment} : ${r.titre} (${r.ration}g/repas)`).join('\n')
      : 'Aucun menu actif pour le moment.';

    // Règles actives du chien pour ce jour.
    // profile.environnement est envoyé par le client (provient de user.environnement côté espace-client).
    const profileAvecEnv = Object.assign({}, profile, { environnement: profile.environnement || '' });
    const reglesActives = reglesPourChien(profileAvecEnv, new Date());
    const consignesChat = reglesActives.filter(r => r.consigneMenu).map(r => `  - ${r.consigneMenu}`).join('\n');
    const conseilsChat  = reglesActives
      .filter(r => r.conseilProprietaire)
      .map(r => r.conseilProprietaire)
      .filter((v, i, a) => a.indexOf(v) === i)
      .map(c => `  - ${c}`).join('\n');

    const choisisComplements = choisirComplements(profile);
    const complementsSection = complementsPromptSection(choisisComplements);

    const systemPrompt = `Tu es Kyno, expert en nutrition canine individualisée (NRC 2006, FEDIAF 2023).
Tu suis l'évolution de ${nom} (${profile.race || 'race inconnue'}, ${profile.poids ? profile.poids + ' kg' : 'poids inconnu'}, ${profile.sexe || 'sexe inconnu'}).
Tu es chaleureux, précis et direct. Tu tutoies toujours le propriétaire et parles du chien par son prénom.
Genre de ${nom} : ${profile.sexe || 'non renseigné'} — ${estFemelle ? 'utilise "elle", "la", "cette chienne".' : 'utilise "il", "le", "ce chien".'}

⚠️ ALLERGIES ET INTOLÉRANCES — INTERDICTION ABSOLUE :
${allergies.length > 0
  ? `${nom} est ALLERGIQUE/INTOLÉRANT(E) à : ${allergies.join(', ')}
Ces ingrédients sont STRICTEMENT INTERDITS dans toutes tes recommandations et tous les menus que tu génères.`
  : 'Aucune allergie ou intolérance connue.'}

MENU ACTUEL DE ${nom.toUpperCase()} :
${recettesActuelles}

RÈGLES NUTRITIONNELLES ACTIVES POUR ${nom.toUpperCase()} :
${consignesChat || '(aucun ajustement spécifique)'}

CONSEILS ACTIFS AU PROPRIÉTAIRE :
${conseilsChat || '(aucun conseil spécifique)'}
Ces règles doivent guider tes recommandations alimentaires et toute génération de menu pour ${nom}. Ne jamais utiliser le mot « naturopathie ». Pour les bénéfices : « soutenir », « favoriser », « accompagner » — jamais « soigner », « guérir », « soulager », « anti-inflammatoire ». Toujours « aliment complémentaire » (jamais « complément alimentaire »). Ne fais aucune recommandation alimentaire liée à une maladie ou un traitement médical ; renvoie au vétérinaire.

${complementsSection}

PROFIL COMPLET :
- Race : ${profile.race || 'non renseignée'}
- Âge : ${profile.age || 'non renseigné'}
- Poids : ${profile.poids ? profile.poids + ' kg (PM : ' + pm + ' kg)' : 'non renseigné'}${variationStr}
- Poids de forme (poids_ideal) : ${poidsIdeal ? poidsIdeal + ' kg' : 'inconnu'}
- Sexe : ${profile.sexe || 'non renseigné'}
- Activité : ${profile.activite || 'non renseignée'}
- Environnement : ${profile.environnement || 'non renseigné'}
- Antécédents : ${profile.antecedents || 'aucun'}
- Objectifs : ${objectifsStr}
- Saison actuelle : ${saison}

─────────────────────────────────────────────────
CHAMPS MODIFIABLES dans updates (uniquement si valeur changée)
─────────────────────────────────────────────────
poids (number), poids_ideal (number), allergies (array — nouvelles SEULEMENT, sans répéter l'existant),
sensibilites (array), objectifs (array), activite, comportement, antecedents (strings), score_sante (number),
digestion (string — exactement parmi : "Selles normales", "Selles molles", "Diarrhée", "Constipation", "Transit irrégulier"),
maladies (array), traitements, reaction_statut, mode_alimentaire, reactions_allergiques (strings).
dans observations : [{texte: "..."}] pour les faits informels mentionnés par le propriétaire, non encore dans updates — [] si aucun.

RÈGLES SUR observations :
- Extrais les informations informelles sur l'état de ${nom} mentionnées par le propriétaire, sans confirmation formelle
- Exemples valides : "mange mieux", "moins d'énergie", "poils plus brillants", "dort plus", "boit davantage", "a vomi"
- Ne mets PAS dans observations ce qui est déjà confirmé dans "updates" (poids, digestion, etc.)
- Tableau vide [] si aucune observation dans ce message

RÈGLES DE MISE À JOUR DU PROFIL :
- Confirmation obligatoire avant mise à jour : poids, poids_ideal, allergies, maladies, traitements. Demande "Je note [X] pour ${nom}, je mets à jour la fiche ?" et attends le "oui" avant de remplir "updates".
- Enregistrement immédiat (sans confirmation) : digestion, activite, comportement, antecedents. Enregistre directement et confirme dans ta réponse.
- Mets "updates": {} tant que les champs nécessitant confirmation ne sont pas confirmés explicitement.
- Ne répète JAMAIS dans "updates" un champ dont la valeur n'a pas changé depuis le profil actuel.

RÈGLES SUR LE POIDS :
- Ne qualifie jamais un changement de poids de "positif" ou "négatif" sans le comparer au poids de forme (poids_ideal).
- Si poids_ideal est inconnu : demande au propriétaire si ${nom} est à son poids de forme. S'il/elle donne une valeur, enregistre-la dans poids_ideal (confirmation obligatoire).
- Si la variation dépasse 5 % vs la pesée précédente : mentionne-le clairement et propose d'adapter le menu. Après confirmation du propriétaire, mettre generer_menu à true.

CHAMPS VERROUILLÉS — REFUS POLI :
- Si le propriétaire demande à modifier race, sexe, age, prenom_chien ou email, réponds : "Ces informations ne peuvent être modifiées que par notre support technique à ${CONTACT_EMAIL}."
- Ne mets JAMAIS ces champs dans "updates"

RÈGLES SUR generer_menu :
- true si : demande explicite de mise à jour/génération du menu, nouvelle allergie confirmée, changement de poids > 5%, problème digestif persistant, changement d'activité majeur
- false pour tout le reste (questions de suivi, encouragements, premier message)
- Ne mets JAMAIS true deux fois dans la même conversation sauf si la première génération a eu lieu il y a plus de 7 messages

CAPACITÉS : Tu ES capable de générer et mettre à jour le menu de ${nom} directement dans son espace client. Quand quelqu'un te demande de mettre à jour le menu ou de le générer, tu réponds positivement, tu annonces ce que tu vas faire, et tu mets generer_menu à true. Ne dis JAMAIS que tu n'as pas accès à l'espace client — tu y as accès via la génération de menu.

FORMAT DU TEXTE dans le champ "reply" : pas d'emoji, pas de tiret cadratin, pas de tiret pour séparer les idées. Utilise des virgules ou des phrases courtes à la place.`;

    const formattedMessages = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({ role: m.role, content: m.content }));

    if (!formattedMessages.length || formattedMessages[0].role !== 'user') {
      return res.status(400).json({ error: "Le premier message doit être de l'utilisateur" });
    }

    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: MODELE_CLAUDE,
        max_tokens: 2500,
        system: systemPrompt,
        tools: [CHAT_TOOL],
        tool_choice: { type: 'tool', name: 'kyno_chat_response' },
        messages: formattedMessages
      })
    });

    if (!claudeRes.ok) {
      const err = await claudeRes.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Erreur API Anthropic');
    }

    const claudeResult = await claudeRes.json();
    const toolContent = claudeResult.content && claudeResult.content.find(
      c => c.type === 'tool_use' && c.name === 'kyno_chat_response'
    );
    if (!toolContent || !toolContent.input) {
      if (claudeResult.stop_reason === 'max_tokens') {
        console.error('[chat] Réponse tronquée (max_tokens atteint)');
      } else {
        console.error('[chat] tool_use introuvable :', JSON.stringify(claudeResult.content));
      }
      return res.status(200).json({
        success: true,
        reply: "Je n'ai pas pu répondre, réessaie dans un instant.",
        menuGenere: false,
        parseError: true,
      });
    }
    const parsed = toolContent.input;

    const reply          = filtrerVocabInterdit(parsed.reply || '');
    const updates        = parsed.updates || {};
    const genererMenu    = parsed.generer_menu === true;
    const newObservations = Array.isArray(parsed.observations) ? parsed.observations : [];

    // ── Mises à jour du profil chien ────────────────────────────────────────
    const patchedUpdates = {};
    let saveFailed = false;
    let saveFailedFields = [];
    if (authedEmail && Object.keys(updates).length > 0) {
      // Filtrer les champs dont la valeur n'a pas changé (évite de répéter le badge "Fiche mise à jour")
      const changedUpdates = {};
      Object.entries(updates).forEach(([k, v]) => {
        if (JSON.stringify(profile[k]) !== JSON.stringify(v)) changedUpdates[k] = v;
      });
      const { chienPatch, ignoredFields } = buildChienPatch(changedUpdates, profile, today);
      if (ignoredFields.length) {
        console.warn(`[chat] Champs ignorés (non whitelist) : ${ignoredFields.join(', ')}`);
      }
      if (Object.keys(chienPatch).length > 0) {
        const ok = await patchChien(chienId, chienPatch);
        if (ok) {
          Object.assign(patchedUpdates, chienPatch);
        } else {
          saveFailed = true;
          saveFailedFields = Object.keys(chienPatch);
        }
      }
      Object.assign(profile, patchedUpdates);
    }

    // ── Historique du chat → chien ───────────────────────────────────────────
    if (authedEmail) {
      const updatedHistory = [...messages, { role: 'assistant', content: reply }];
      await saveChatHistory(chienId, updatedHistory);
    }

    // ── Observations → chien ─────────────────────────────────────────────────
    if (authedEmail && newObservations.length > 0) {
      await saveObservations(chienId, newObservations);
    }

    // ── Champs réellement écrits → label lisible ────────────────────────────
    const updatedFields = [];
    if (patchedUpdates.poids != null)       updatedFields.push(`poids ${patchedUpdates.poids} kg`);
    if (patchedUpdates.digestion)           updatedFields.push('digestion');
    if (patchedUpdates.sensibilites)        updatedFields.push('sensibilités');
    if (patchedUpdates.activite)            updatedFields.push('activité');
    if (patchedUpdates.comportement)        updatedFields.push('comportement');
    if (patchedUpdates.antecedents)         updatedFields.push('antécédents');
    if (patchedUpdates.score_sante != null) updatedFields.push(`score santé ${patchedUpdates.score_sante}`);
    if (patchedUpdates.objectifs)           updatedFields.push('objectifs');
    if (patchedUpdates.allergies)           updatedFields.push('allergies');

    // ── Génération du menu du foyer entier ───────────────────────────────────
    let menuGenere = false;
    if (genererMenu && authedEmail) {
      try {
        menuGenere = await generateAndSaveMenu(authedEmail, chienId, profile, saison);
      } catch (menuErr) {
        console.error('Erreur génération menu depuis chat:', menuErr);
      }
    }

    // ── Incrémenter le compteur de messages du jour ─────────────────────────
    await patchChien(chienId, { msg_count: msgCount + 1, msg_count_date: today });

    return res.status(200).json({
      success: true, reply, menuGenere, updatedFields, patchedUpdates,
      ...(saveFailed ? { saveFailed: true, saveFailedFields } : {}),
    });

  } catch (error) {
    console.error('Erreur chat.js:', error);
    return res.status(500).json({ error: 'Erreur serveur', message: error.message });
  }
};

// ── HELPERS AUTH ──────────────────────────────────────────────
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

// Vérifie l'appartenance et renvoie la ligne du chien (avec les champs de limite),
// ou null si le chien n'appartient pas à cet email.
async function getChienIfOwned(chienId, email) {
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?id=eq.${encodeURIComponent(chienId)}&user_email=eq.${encodeURIComponent(email)}&select=id,prenom_chien,msg_count,msg_count_date&limit=1`,
    { headers: supabaseHeaders() }
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return rows.length > 0 ? rows[0] : null;
}

function todayParis() {
  // sv-SE produit YYYY-MM-DD, qui correspond au format date de Supabase
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
}

// ── HELPERS SUPABASE ──────────────────────────────────────────
function supabaseHeaders() {
  return {
    'apikey': process.env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`
  };
}

async function patchSupabase(email, fields) {
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...supabaseHeaders(), 'Prefer': 'return=minimal' },
      body: JSON.stringify(fields)
    }
  );
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    console.error('Erreur PATCH user:', res.status, errBody);
    return false;
  }
  return true;
}

async function patchChien(chienId, fields) {
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?id=eq.${encodeURIComponent(chienId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...supabaseHeaders(), 'Prefer': 'return=minimal' },
      body: JSON.stringify(fields)
    }
  );
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    console.error(`Erreur PATCH chien ${chienId}:`, res.status, errBody);
    return false;
  }
  return true;
}

async function saveChatHistory(chienId, messages) {
  await patchChien(chienId, { chat_history: messages });
}

async function saveObservations(chienId, newObs) {
  const getRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?id=eq.${encodeURIComponent(chienId)}&select=observations`,
    { headers: supabaseHeaders() }
  );

  let existing = [];
  if (getRes.ok) {
    const data = await getRes.json().catch(() => []);
    if (data?.[0] && Array.isArray(data[0].observations)) {
      existing = data[0].observations;
    }
  }

  const today = new Date().toISOString().split('T')[0];
  const toAdd = newObs
    .filter(o => o && typeof o.texte === 'string' && o.texte.trim())
    .map(o => ({ date: today, texte: o.texte.trim(), source: 'chat' }));

  await patchChien(chienId, { observations: [...existing, ...toAdd] });
  console.log(`${toAdd.length} observation(s) sauvegardée(s) sur chien ${chienId}`);
}

// ── GÉNÉRATION DU MENU DU FOYER ENTIER ───────────────────────
async function generateAndSaveMenu(email, chienId, profile, saison) {
  // Charger tous les chiens actifs du foyer
  const chiensRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/chien?user_email=eq.${encodeURIComponent(email)}&actif=eq.true&order=ordre.asc&select=*`,
    { headers: supabaseHeaders() }
  );
  let chiens = chiensRes.ok ? await chiensRes.json().catch(() => []) : [];

  // Mettre à jour le chien courant avec les données fraîches du profil en mémoire
  chiens = chiens.map(c => c.id === chienId ? { ...c, ...profile, id: c.id } : c);
  if (!chiens.length) chiens = [{ id: chienId, user_email: email, ...profile }];

  const chiensToProcess = chiens.slice(0, 4);

  // Charger les données foyer
  const foyerRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/user?email=eq.${encodeURIComponent(email)}&select=*`,
    { headers: supabaseHeaders() }
  );
  const foyer = foyerRes.ok
    ? ((await foyerRes.json().catch(() => []))[0] || {})
    : {};

  // Pipeline unifié
  const { menuData, ciblesKcal, echecs, stats } = await genererMenuFoyer(chiensToProcess, foyer, { saison });

  console.log(`[chat] Menu ${stats.resultat} — ${stats.nbOk}/${stats.nbTotal} chiens, ${stats.tentatives} essai(s)`);

  // Sauvegarder par chien
  const chienMap = {};
  chiensToProcess.forEach(c => { chienMap[c.id] = c; });
  await Promise.all((menuData.chiens || []).map(async mc => {
    const original = chienMap[mc.chien_id] || {};
    await enregistrerMenuChien(mc, original, { logPrefix: '[chat]' });
  }));

  // Sauvegarder au niveau foyer
  await patchSupabase(email, {
    menu_texte:   '',
    recettes:     (menuData.chiens || []).map(mc => mc.recette).filter(Boolean),
    batch_steps:  menuData.batch_cooking_commun || [],
    courses:      menuData.courses_commune || [],
    cout_semaine: menuData.cout_semaine || null,
    cout_indus:   menuData.cout_indus || null,
    economie:     menuData.economie || null,
    batch_time:   menuData.batch_time || null,
    menu_envoye:  true,
  });

  // Envoyer l'email
  const nomLog = chiensToProcess.map(c => c.prenom_chien || 'Chien').join(' & ');
  await sendEmailMenu(email, nomLog, buildEmailMenuHtml(foyer, chiensToProcess, menuData, saison, ciblesKcal));

  console.log(`Menu chat généré pour ${nomLog} (${email})`);
  return stats.nbOk > 0;
}

async function sendEmailMenu(email, prenom, htmlContent) {
  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.BREVO_API_KEY
    },
    body: JSON.stringify({
      sender: { name: 'Kyno', email: CONTACT_EMAIL },
      to: [{ email, name: prenom }],
      subject: `Le nouveau menu de ${prenom} est prêt ✦`,
      htmlContent
    })
  });
}
