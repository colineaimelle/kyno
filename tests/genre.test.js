'use strict';

// Tests de neutraliserGenre() — vérifie que les tournures genrées sont remplacées.

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

const GENRE_SUBS = [
  [/\btu\s+(?:en\s+)?seras\s+prévenu(?:e|\(e\))?(?=[\s.,;:!?]|$)/g, 'on te préviendra'],
  [/\btu\s+es\s+attenti(?:f|ve?)\b/g, 'tu prends soin de lui'],
  [/\baussi\s+attenti(?:f|ve?)\b/g, 'aussi aux petits soins'],
  [/\bsi\s+attenti(?:f|ve?)\b/g, "si à l'écoute"],
  [/\btrès\s+attenti(?:f|ve?)\b/g, "très à l'écoute"],
  [/\btellement\s+attenti(?:f|ve?)\b/g, "tellement à l'écoute"],
  [/\battentif\(ve?\)/g, "à l'écoute"],
  [/\battentif\.ve\b/g, "à l'écoute"],
  [/\baussi\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, 'aussi dévoué'],
  [/\bsi\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, 'si dévoué'],
  [/\btrès\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, 'très dévoué'],
  [/\btellement\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, 'tellement dévoué'],
  [/\bimpliqué\(e\)/g, 'dévoué'],
  [/\bimpliqué\.e\b/g, 'dévoué'],
  [/\bsûr(?:e)?\s+de\s+toi\b/g, 'en confiance'],
  [/\bprévenu\(e\)/g, 'informé par email'],
];

function neutraliserGenre(text) {
  if (!text) return text;
  for (const [re, rep] of GENRE_SUBS) {
    text = text.replace(re, rep);
  }
  return text;
}

console.log('\n=== neutraliserGenre ===\n');

// "tu seras prévenu" → "on te préviendra"
{
  const r = neutraliserGenre("tu seras prévenu dès l'ouverture.");
  assert(r === "on te préviendra dès l'ouverture.", '"tu seras prévenu" → "on te préviendra"');
}
{
  const r = neutraliserGenre("tu seras prévenue dès l'ouverture.");
  assert(r === "on te préviendra dès l'ouverture.", '"tu seras prévenue" → "on te préviendra"');
}
// ne pas doubler "par email" si déjà présent
{
  const r = neutraliserGenre('tu seras prévenu par email.');
  assert(r === 'on te préviendra par email.', '"tu seras prévenu par email" : pas de doublon');
}

// "aussi attentif/attentive"
{
  const r = neutraliserGenre('Tu es aussi attentif à ses besoins.');
  assert(r === 'Tu es aussi aux petits soins à ses besoins.', '"aussi attentif" → "aussi aux petits soins"');
  assert(!r.match(/\battentif\b/), '"attentif" supprimé');
}
{
  const r = neutraliserGenre('si attentive à lui.');
  assert(r === "si à l'écoute à lui.", '"si attentive" → "si à l\'écoute"');
}
{
  const r = neutraliserGenre('très attentif à ses signaux.');
  assert(r === "très à l'écoute à ses signaux.", '"très attentif" → "très à l\'écoute"');
}

// "attentif(ve)" écriture inclusive
{
  const r = neutraliserGenre('un maître attentif(ve) à ses signaux.');
  assert(r.includes("à l'écoute"), '"attentif(ve)" → "à l\'écoute"');
}

// "impliqué(e)"
{
  const r = neutraliserGenre('Tu es impliqué(e) dans son quotidien.');
  assert(r === 'Tu es dévoué dans son quotidien.', '"impliqué(e)" → "dévoué"');
}
{
  const r = neutraliserGenre('Tu es aussi impliqué que possible.');
  assert(r === 'Tu es aussi dévoué que possible.', '"aussi impliqué" → "aussi dévoué"');
}
{
  const r = neutraliserGenre('si impliquée dans sa santé.');
  assert(r === 'si dévoué dans sa santé.', '"si impliquée" → "si dévoué"');
}

// "sûr(e) de toi"
{
  const r = neutraliserGenre('Tu peux être sûr de toi sur ce choix.');
  assert(r === 'Tu peux être en confiance sur ce choix.', '"sûr de toi" → "en confiance"');
}
{
  const r = neutraliserGenre('sûre de toi dans ta démarche.');
  assert(r === 'en confiance dans ta démarche.', '"sûre de toi" → "en confiance"');
}

// "tu en seras prévenu(e)" → première règle l'absorbe entièrement
{
  const r = neutraliserGenre('tu en seras prévenu(e).');
  assert(r === 'on te préviendra.', '"tu en seras prévenu(e)" → "on te préviendra"');
}
// "prévenu(e)" isolé (sans "tu seras" devant)
{
  const r = neutraliserGenre('les places, tu seras informé, prévenu(e) dès que possible.');
  assert(r.includes('informé par email'), '"prévenu(e)" isolé → "informé par email"');
}

// Texte neutre inchangé
{
  const txt = "Viva a de la chance de t'avoir à ses côtés.";
  assert(neutraliserGenre(txt) === txt, 'texte déjà neutre inchangé');
}

// Null/vide — pas de crash
assert(neutraliserGenre(null) === null, 'null → null');
assert(neutraliserGenre('') === '', 'vide → vide');

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
