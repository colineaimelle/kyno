'use strict';

const { genererJeton, hashJeton, verifierRangee, estLimite, MAX_ENVOIS_HEURE } = require('../api/_lib/connexion-jeton');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  OK  ${msg}`); passed++; }
  else       { console.error(`  ECHEC  ${msg}`); failed++; }
}

console.log('\n── genererJeton ──');

{
  const { raw, hash, expire_le } = genererJeton();
  assert(typeof raw === 'string' && raw.length >= 40, 'raw >= 40 chars base64url');
  assert(/^[A-Za-z0-9_-]+$/.test(raw), 'raw ne contient que des chars URL-safe');
  assert(typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash), 'hash sha256 hex 64 chars');
  assert(hash === hashJeton(raw), 'hashJeton(raw) reproduit le hash');
  const diff = new Date(expire_le) - Date.now();
  assert(diff > 6.9 * 86400 * 1000 && diff < 7.1 * 86400 * 1000, 'expire dans 7 jours +/- 2h');
  const { raw: r2, hash: h2 } = genererJeton();
  assert(raw !== r2, 'deux jetons sont differents');
  assert(hash !== h2, 'deux hashs sont differents');
}

console.log('\n── hashJeton ──');

{
  assert(hashJeton('abc') === hashJeton('abc'), 'deterministe');
  assert(hashJeton('abc') !== hashJeton('ABC'), 'sensible a la casse');
  assert(/^[0-9a-f]{64}$/.test(hashJeton('test')), 'format hex 64 chars');
}

console.log('\n── verifierRangee : jeton valide ──');

{
  const future = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
  const r = verifierRangee({ hash: 'x', email: 'a@b.com', expire_le: future, utilise_le: null });
  assert(r.ok === true, 'jeton valide -> ok true');
  assert(r.raison === undefined, 'jeton valide -> pas de raison');
}

console.log('\n── verifierRangee : jeton expire ──');

{
  const passe = new Date(Date.now() - 1000).toISOString();
  const r = verifierRangee({ hash: 'x', email: 'a@b.com', expire_le: passe, utilise_le: null });
  assert(r.ok === false, 'jeton expire -> ok false');
  assert(r.raison === 'expire', 'raison = expire');
  const rNull = verifierRangee(null);
  assert(rNull.ok === false && rNull.raison === 'expire', 'rangee null -> expire');
}

console.log('\n── verifierRangee : jeton reutilise ──');

{
  const future = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
  const maintenant = new Date().toISOString();
  const r = verifierRangee({ hash: 'x', email: 'a@b.com', expire_le: future, utilise_le: maintenant });
  assert(r.ok === false, 'jeton reutilise -> ok false');
  assert(r.raison === 'utilise', 'raison = utilise');
}

console.log('\n── double clic (simulation atomique) ──');

{
  const future = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
  const maintenant = new Date().toISOString();
  // Premier clic : rangee telle quelle en DB (utilise_le = null)
  const avant = { hash: 'h', email: 'a@b.com', expire_le: future, utilise_le: null };
  const r1 = verifierRangee(avant);
  assert(r1.ok === true, 'double-clic: 1er appel -> ok');
  // Le PATCH atomique positionne utilise_le — deuxieme clic recoit la rangee modifiee
  const apres = { ...avant, utilise_le: maintenant };
  const r2 = verifierRangee(apres);
  assert(r2.ok === false && r2.raison === 'utilise', 'double-clic: 2e appel -> utilise');
}

console.log('\n── estLimite : rate limit 3/heure ──');

{
  assert(MAX_ENVOIS_HEURE === 3, 'constante MAX_ENVOIS_HEURE = 3');
  assert(estLimite(0) === false, '0 envoi -> pas limite');
  assert(estLimite(1) === false, '1 envoi -> pas limite');
  assert(estLimite(2) === false, '2 envois -> pas limite');
  assert(estLimite(3) === true,  '3 envois -> limite atteinte');
  assert(estLimite(10) === true, '10 envois -> limite atteinte');
  // Meme message que l'email existe ou non : logic dans connexion.js, pas ici.
}

// Note: le cas "deja connecte" est gere cote client dans connexion.html
// (verification de la session Supabase dans localStorage avant le POST)
// et ne peut pas etre teste en Node.js sans navigateur.

console.log(`\n${passed + failed} tests : ${passed} OK, ${failed} echec(s)\n`);
if (failed > 0) process.exit(1);
