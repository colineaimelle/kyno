'use strict';

// tests/foyer.test.js
// Vérifie que l'upsert du quiz ne peut pas écraser les champs sensibles d'un compte existant.

const { buildFoyerInsertBody, buildFoyerPatchBody } = require('../api/generate');

const CHAMPS_SENSIBLES = [
  'statut', 'plan', 'menu_envoye', 'jour_envoi', 'source',
  'formule', 'subscription_started_at',
  'fondateur', 'echeance', 'paiement_statut', 'periode',
];

const quizData = {
  email:      'test@example.com',
  plan:       'waitlist',
  jourEnvoi:  3,
  equipement: ['four', 'mixeur'],
  tempsPrep:  '30 min',
  coursesOu:  ['supermarché'],
  attentes:   'Améliorer la digestion',
  source:     'instagram',
};

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log('  OK  ' + msg); passed++; }
  else       { console.error('  KO  ' + msg); failed++; }
}

console.log('\n=== Tests foyer upsert ===\n');

// 1. buildFoyerInsertBody contient les champs de création de compte
console.log('1. buildFoyerInsertBody — champs de création');
{
  const b = buildFoyerInsertBody(quizData, 'waitlist');
  assert('statut'      in b,           'statut présent dans INSERT');
  assert(b.statut      === 'waitlist', 'statut = waitlist');
  assert('plan'        in b,           'plan présent dans INSERT');
  assert('menu_envoye' in b,           'menu_envoye présent dans INSERT');
  assert(b.menu_envoye === false,      'menu_envoye = false dans INSERT');
  assert('jour_envoi'  in b,           'jour_envoi présent dans INSERT');
  assert(b.jour_envoi  === 3,          'jour_envoi = 3 (valeur du quiz)');
  assert('source'      in b,           'source présent dans INSERT');
}

// 2. buildFoyerPatchBody ne contient AUCUN champ sensible
console.log('\n2. buildFoyerPatchBody — champs sensibles absents');
{
  const b = buildFoyerPatchBody(quizData);
  for (const champ of CHAMPS_SENSIBLES) {
    assert(!(champ in b), `${champ} absent du PATCH`);
  }
}

// 3. buildFoyerPatchBody contient uniquement les préférences quiz
console.log('\n3. buildFoyerPatchBody — champs quiz présents');
{
  const b = buildFoyerPatchBody(quizData);
  assert('rapport_envoye' in b, 'rapport_envoye présent');
  assert('equipement'     in b, 'equipement présent');
  assert('temps_prep'     in b, 'temps_prep présent');
  assert('courses_ou'     in b, 'courses_ou présent');
  assert('attentes'       in b, 'attentes présent');
}

// 4. Compte 'actif' qui refait le quiz → statut, formule et jour_envoi non écrasés
// Le PATCH ne contient pas statut/formule/menu_envoye/jour_envoi.
// L'INSERT est ignoré (ignore-duplicates) → les valeurs DB sont préservées.
console.log('\n4. Compte actif refait le quiz — données de compte inchangées');
{
  // État DB avant quiz : jour_envoi=5 (vendredi choisi dans l'espace client)
  const etatDB = { statut: 'actif', formule: 'kyno', menu_envoye: true, jour_envoi: 5 };

  // Simuler l'effet du PATCH : seuls les champs du patch body sont mis à jour
  const patch = buildFoyerPatchBody({ ...quizData, email: 'actif@example.com' });
  const etatApres = { ...etatDB, ...patch };

  assert(etatApres.statut      === 'actif', 'statut reste actif après quiz');
  assert(etatApres.formule     === 'kyno',  'formule reste kyno après quiz');
  assert(etatApres.menu_envoye === true,    'menu_envoye reste true après quiz');
  assert(etatApres.jour_envoi  === 5,       'jour_envoi reste 5 (vendredi) après quiz');
}

// 5. buildFoyerInsertBody : statut transmis tel quel (pas de valeur par défaut parasite)
console.log('\n5. buildFoyerInsertBody — statut fidèle à l\'appelant');
{
  assert(buildFoyerInsertBody(quizData, 'waitlist').statut === 'waitlist', 'waitlist → waitlist');
  assert(buildFoyerInsertBody(quizData, 'actif').statut    === 'actif',    'actif → actif');
  assert(buildFoyerInsertBody(quizData, 'beta').statut     === 'beta',     'beta → beta');
}

console.log('\n' + '─'.repeat(40));
console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
if (failed > 0) process.exit(1);
