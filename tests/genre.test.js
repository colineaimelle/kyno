'use strict';

// Tests de neutraliserGenre(text, prenom) — vérifie les tournures entières sans accord genré.

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

function neutraliserGenre(text, prenom) {
  if (!text) return text;
  const nom = prenom ? String(prenom) : 'ton chien';
  return text
    .replace(/\btu\s+(?:en\s+)?seras\s+prévenu(?:e|\(e\))?(?=[\s.,;:!?]|$)/gi, 'on te préviendra par email')
    .replace(/\btu\s+es\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?attenti(?:f|ve?)\b/gi, `${nom} a de la chance de t'avoir`)
    .replace(/\b(?:si|aussi|très|tellement|vraiment)\s+attenti(?:f|ve?)\b/g, `aux petits soins pour ${nom}`)
    .replace(/\battentif\(ve\)/g, `aux petits soins pour ${nom}`)
    .replace(/\battentif\.ve\b/g, `aux petits soins pour ${nom}`)
    .replace(/\btu\s+es\s+(?:(?:si|aussi|très|tellement|vraiment)\s+)?impliqué(?:e?)(?=[\s.,;:!?]|$)/gi, `tu t'y consacres pour ${nom}`)
    .replace(/\b(?:si|aussi|très|tellement|vraiment)\s+impliqué(?:e?)(?=[\s.,;:!?]|$)/g, `aux petits soins pour ${nom}`)
    .replace(/\bimpliqué\(e\)/g, `aux petits soins pour ${nom}`)
    .replace(/\bimpliqué\.e\b/g, `aux petits soins pour ${nom}`)
    .replace(/\bsûr(?:e)?\s+de\s+toi\b/g, 'en confiance')
    .replace(/\bprévenu\(e\)/g, 'au courant par email');
}

console.log('\n=== neutraliserGenre ===\n');

// "tu seras prévenu" → "on te préviendra par email"
{
  const r = neutraliserGenre("tu seras prévenu dès l'ouverture.", 'Viva');
  assert(r === "on te préviendra par email dès l'ouverture.", '"tu seras prévenu" → "on te préviendra par email"');
}
{
  const r = neutraliserGenre("tu seras prévenue dès l'ouverture.", 'Viva');
  assert(r === "on te préviendra par email dès l'ouverture.", '"tu seras prévenue" → "on te préviendra par email"');
}
{
  const r = neutraliserGenre('tu en seras prévenu(e).', 'Viva');
  assert(r === 'on te préviendra par email.', '"tu en seras prévenu(e)" absorbé entièrement');
}

// "tu es attentif|attentive" → "[nom] a de la chance de t'avoir"
{
  const r = neutraliserGenre("Tu es attentif à ses signaux.", 'Viva');
  assert(!r.match(/\battentif\b/), '"attentif" éliminé');
  assert(r.includes("Viva a de la chance de t'avoir"), '"tu es attentif" → "[nom] a de la chance de t\'avoir"');
}
{
  const r = neutraliserGenre("Tu es si attentive à ses besoins.", 'Neuf');
  assert(!r.match(/\battentiv/), '"attentive" éliminée');
  assert(r.includes("Neuf a de la chance de t'avoir"), '"tu es si attentive" → "[nom] a de la chance de t\'avoir"');
}

// "(adv) attentif|attentive" sans "tu es" → "aux petits soins pour [nom]"
{
  const r = neutraliserGenre("un propriétaire aussi attentif à lui.", 'Viva');
  assert(!r.match(/\battentif\b/), '"attentif" éliminé (sans tu es)');
  assert(r.includes('aux petits soins pour Viva'), '"aussi attentif" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("si attentive à ses moindres signaux.", 'Viva');
  assert(!r.match(/\battentiv/), '"attentive" éliminée (sans tu es)');
  assert(r.includes('aux petits soins pour Viva'), '"si attentive" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("très attentif à ses besoins.", 'Neuf');
  assert(r.includes('aux petits soins pour Neuf'), '"très attentif" → "aux petits soins pour [nom]"');
}

// écriture inclusive
{
  const r = neutraliserGenre("un maître attentif(ve) à ses signaux.", 'Viva');
  assert(!r.includes('attentif'), '"attentif(ve)" éliminé');
  assert(r.includes('aux petits soins pour Viva'), '"attentif(ve)" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("un propriétaire attentif.ve.", 'Viva');
  assert(!r.includes('attentif'), '"attentif.ve" éliminé');
}

// "tu es impliqué(e)" → "tu t'y consacres pour [nom]"
{
  const r = neutraliserGenre("tu es très impliqué dans sa santé.", 'Viva');
  assert(!r.match(/\bimpliqué\b/), '"impliqué" éliminé');
  assert(r.includes("tu t'y consacres pour Viva"), '"tu es très impliqué" → "tu t\'y consacres pour [nom]"');
}
{
  const r = neutraliserGenre("tu es impliquée dans son quotidien.", 'Neuf');
  assert(!r.match(/\bimpliqué/), '"impliquée" éliminée');
  assert(r.includes("tu t'y consacres pour Neuf"), '"tu es impliquée" → "tu t\'y consacres pour [nom]"');
}

// "(adv) impliqué(e)" sans "tu es" → "aux petits soins pour [nom]"
{
  const r = neutraliserGenre("un maître aussi impliqué que toi.", 'Viva');
  assert(!r.match(/\bimpliqué\b/), '"impliqué" éliminé (aussi, sans tu es)');
  assert(r.includes('aux petits soins pour Viva'), '"aussi impliqué" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("si impliquée dans sa santé.", 'Neuf');
  assert(r.includes('aux petits soins pour Neuf'), '"si impliquée" → "aux petits soins pour [nom]"');
}

// écriture inclusive impliqué
{
  const r = neutraliserGenre("un propriétaire impliqué(e) au quotidien.", 'Viva');
  assert(!r.includes('impliqué'), '"impliqué(e)" éliminé');
  assert(r.includes('aux petits soins pour Viva'), '"impliqué(e)" → "aux petits soins pour [nom]"');
}

// "sûr(e) de toi" → "en confiance"
{
  const r = neutraliserGenre("Tu peux être sûr de toi sur ce choix.", 'Viva');
  assert(r === "Tu peux être en confiance sur ce choix.", '"sûr de toi" → "en confiance"');
}
{
  const r = neutraliserGenre("sûre de toi dans ta démarche.", 'Neuf');
  assert(r === "en confiance dans ta démarche.", '"sûre de toi" → "en confiance"');
}

// "prévenu(e)" isolé → "au courant par email"
{
  const r = neutraliserGenre("tu seras tenu prévenu(e) rapidement.", 'Viva');
  assert(!r.includes('prévenu(e)'), '"prévenu(e)" isolé éliminé');
  assert(r.includes('au courant par email'), '"prévenu(e)" → "au courant par email"');
}

// Aucun terme résiduel masculin dans une phrase composée
{
  const r = neutraliserGenre("Tu es aussi attentif et très impliqué.", 'Viva');
  assert(!r.match(/\battentif\b/), 'pas de "attentif" résiduel');
  assert(!r.match(/\bimpliqué\b/), 'pas de "impliqué" résiduel');
}

// Pas de "dévoué" (ancien remplacement masculin) dans les sorties
{
  const r = neutraliserGenre("Tu es si impliqué dans sa vie.", 'Viva');
  assert(!r.includes('dévoué'), 'pas de "dévoué" (ancien remplacement masculin)');
}

// Fallback sans prénom → "ton chien"
{
  const r = neutraliserGenre("tu es très attentif.", null);
  assert(r.includes("ton chien a de la chance de t'avoir"), 'fallback "ton chien" sans prénom');
}

// Texte déjà neutre inchangé
{
  const txt = "Viva a de la chance de t'avoir à ses côtés.";
  assert(neutraliserGenre(txt, 'Viva') === txt, 'texte neutre inchangé');
}
{
  const txt = "on te préviendra par email dès l'ouverture.";
  assert(neutraliserGenre(txt, 'Viva') === txt, 'tournure neutre déjà présente inchangée');
}

// Null / vide — pas de crash
assert(neutraliserGenre(null) === null, 'null → null');
assert(neutraliserGenre('') === '', 'vide → vide');

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
