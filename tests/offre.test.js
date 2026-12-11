'use strict';

// tests/offre.test.js
// Tests unitaires pour api/_lib/offre.js
// Tous les tests sont synchrones (droits et computeLimiteChat sont des fonctions pures).

const { droits, computeLimiteChat } = require('../api/_lib/offre');
const {
  MSG_LIMIT_PREMIERS_JOURS,
  MSG_LIMIT_KYNO,
  MSG_LIMIT_KYNO_PLUS,
  MSG_LIMIT_DUREE_JOURS,
} = require('../api/_lib/constantes');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log('  OK  ' + message);
    passed++;
  } else {
    console.error('  KO  ' + message);
    failed++;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function dateIlYA(jours) {
  const d = new Date(Date.now() - jours * 86400000);
  return d.toISOString();
}

console.log('\n=== Tests offre.js ===\n');

// ── 1. droits() — formule gratuit ─────────────────────────────────────────────
console.log('1. droits — gratuit');
{
  const d = droits({ formule: 'gratuit' });
  assert(d.formule             === 'gratuit', 'formule normalisée gratuit');
  assert(d.nb_objectifs        === 1,         'nb_objectifs = 1');
  assert(d.historique_semaines === 0,         'historique_semaines = 0');
  assert(d.courbe_poids        === false,     'courbe_poids = false');
  assert(d.placard             === false,     'placard = false');
  assert(d.rapport_veto        === false,     'rapport_veto = false');
  assert(d.fondateur           === false,     'fondateur = false');
}

// ── 2. droits() — formule kyno ────────────────────────────────────────────────
console.log('\n2. droits — kyno');
{
  const d = droits({ formule: 'kyno', subscription_started_at: dateIlYA(60) });
  assert(d.formule             === 'kyno',    'formule normalisée kyno');
  assert(d.nb_objectifs        === 1,         'nb_objectifs = 1');
  assert(d.historique_semaines === 0,         'historique_semaines = 0');
  assert(d.courbe_poids        === false,     'courbe_poids = false');
  assert(d.placard             === false,     'placard = false');
  assert(d.rapport_veto        === false,     'rapport_veto = false');
  assert(d.chat_par_jour       === MSG_LIMIT_KYNO, `chat_par_jour = ${MSG_LIMIT_KYNO}`);
}

// ── 3. droits() — formule kyno_plus ───────────────────────────────────────────
console.log('\n3. droits — kyno_plus');
{
  const d = droits({ formule: 'kyno_plus', subscription_started_at: dateIlYA(60) });
  assert(d.formule             === 'kyno_plus',   'formule normalisée kyno_plus');
  assert(d.nb_objectifs        === Infinity,       'nb_objectifs = Infinity');
  assert(d.historique_semaines === 4,              'historique_semaines = 4');
  assert(d.courbe_poids        === true,           'courbe_poids = true');
  assert(d.placard             === true,           'placard = true');
  assert(d.rapport_veto        === true,           'rapport_veto = true');
  assert(d.chat_par_jour       === MSG_LIMIT_KYNO_PLUS, `chat_par_jour = ${MSG_LIMIT_KYNO_PLUS}`);
}

// ── 4. droits() — fondateur ───────────────────────────────────────────────────
console.log('\n4. droits — fondateur');
{
  const d = droits({ formule: 'kyno_plus', fondateur: true, subscription_started_at: dateIlYA(60) });
  assert(d.fondateur === true,  'fondateur = true quand posé');
  const d2 = droits({ formule: 'kyno', fondateur: false });
  assert(d2.fondateur === false, 'fondateur = false quand non posé');
}

// ── 5. droits() — formule inconnue → repli gratuit ───────────────────────────
console.log('\n5. droits — formule inconnue');
{
  const d = droits({ formule: 'premium' });
  assert(d.formule             === 'gratuit',  'formule inconnue → gratuit');
  assert(d.historique_semaines === 0,          'historique_semaines = 0');
  assert(d.placard             === false,      'placard = false');
}

// ── 6. droits() — offre vide ou undefined ─────────────────────────────────────
console.log('\n6. droits — offre vide / undefined');
{
  const d1 = droits({});
  assert(d1.formule === 'gratuit', 'offre vide → gratuit');
  const d2 = droits();
  assert(d2.formule === 'gratuit', 'undefined → gratuit');
}

// ── 7. computeLimiteChat — premiers jours ─────────────────────────────────────
console.log('\n7. computeLimiteChat — premiers jours');
{
  // Abonnement commencé il y a 1 jour → période généreuse
  const limite = computeLimiteChat({ formule: 'kyno', subscription_started_at: dateIlYA(1) });
  assert(limite === MSG_LIMIT_PREMIERS_JOURS, `${MSG_LIMIT_PREMIERS_JOURS} msgs pendant premiers ${MSG_LIMIT_DUREE_JOURS} jours`);
}

// ── 8. computeLimiteChat — après période initiale, kyno ──────────────────────
console.log('\n8. computeLimiteChat — après 30 jours, kyno');
{
  const limite = computeLimiteChat({ formule: 'kyno', subscription_started_at: dateIlYA(31) });
  assert(limite === MSG_LIMIT_KYNO, `kyno → ${MSG_LIMIT_KYNO} msgs/jour après période initiale`);
}

// ── 9. computeLimiteChat — après période initiale, kyno_plus ─────────────────
console.log('\n9. computeLimiteChat — après 30 jours, kyno_plus');
{
  const limite = computeLimiteChat({ formule: 'kyno_plus', subscription_started_at: dateIlYA(31) });
  assert(limite === MSG_LIMIT_KYNO_PLUS, `kyno_plus → ${MSG_LIMIT_KYNO_PLUS} msgs/jour après période initiale`);
}

// ── 10. computeLimiteChat — gratuit sans subscription_started_at ─────────────
console.log('\n10. computeLimiteChat — gratuit / sans subscription_started_at');
{
  const l1 = computeLimiteChat({ formule: 'gratuit' });
  assert(l1 === MSG_LIMIT_PREMIERS_JOURS, 'gratuit sans date → limite généreuse');
  const l2 = computeLimiteChat({});
  assert(l2 === MSG_LIMIT_PREMIERS_JOURS, 'offre vide → limite généreuse');
}

// ── 11. Contrôle d'accès — kyno ne peut pas accéder aux droits kyno_plus ──────
console.log('\n11. Contrôle d\'accès — kyno vs kyno_plus');
{
  const d = droits({ formule: 'kyno', subscription_started_at: dateIlYA(60) });
  // Simulation d'une route Kyno+ : vérifie historique_semaines > 0
  assert(d.historique_semaines === 0,  'kyno : historique_semaines = 0 → route historique renverrait 403');
  assert(d.placard             === false, 'kyno : placard = false → route placard renverrait 403');
  assert(d.rapport_veto        === false, 'kyno : rapport_veto = false → route PDF renverrait 403');

  const dPlus = droits({ formule: 'kyno_plus', subscription_started_at: dateIlYA(60) });
  assert(dPlus.historique_semaines > 0, 'kyno_plus : historique_semaines > 0 → accès autorisé');
  assert(dPlus.placard === true,        'kyno_plus : placard = true → accès autorisé');
}

// ── 12. kyno_plus fondateur : même chat_par_jour que kyno_plus standard ───────
console.log('\n12. fondateur — limites chat');
{
  const lFondateur = computeLimiteChat({
    formule: 'kyno_plus',
    fondateur: true,
    subscription_started_at: dateIlYA(60),
  });
  assert(lFondateur === MSG_LIMIT_KYNO_PLUS, `fondateur kyno_plus → ${MSG_LIMIT_KYNO_PLUS} msgs/jour`);
}

// ── Résultat ──────────────────────────────────────────────────────────────────
console.log('\n' + '─'.repeat(40));
console.log(passed + ' réussi(s)  |  ' + failed + ' échec(s)');
if (failed > 0) process.exit(1);
