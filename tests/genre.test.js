'use strict';

// Tests de neutraliserGenre(text, prenom) — vérifie les tournures entières sans accord genré.

const { neutraliserGenre } = require('../api/generate.js');

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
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
// "tu seras prévenu par email" → pas de doublon "par email par email"
{
  const r = neutraliserGenre("tu seras prévenu par email dès l'ouverture.", 'Viva');
  assert(!r.includes('par email par email'), '"par email" original absorbé, pas de doublon');
  assert(r === "on te préviendra par email dès l'ouverture.", '"tu seras prévenu par email" → "on te préviendra par email" sans répétition');
}
{
  const r = neutraliserGenre('tu seras prévenue par email.', 'Neuf');
  assert(!r.includes('par email par email'), '"tu seras prévenue par email" → pas de doublon');
  assert(r === 'on te préviendra par email.', '"tu seras prévenue par email" → "on te préviendra par email"');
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
  assert(!r.match(/\battentif\b/), '"attentif" éliminé (aussi, sans tu es)');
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

// "un maître/maîtresse/propriétaire attentif(ve)" sans adverbe — contexte propriétaire
{
  const r = neutraliserGenre("un maître attentif à ses besoins.", 'Viva');
  assert(!r.match(/\battentif\b/), '"un maître attentif" éliminé');
  assert(r.includes('aux petits soins pour Viva'), '"un maître attentif" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("une maîtresse attentive à ses signaux.", 'Neuf');
  assert(!r.match(/\battentiv/), '"maîtresse attentive" éliminée');
  assert(r.includes('aux petits soins pour Neuf'), '"maîtresse attentive" → "aux petits soins pour [nom]"');
}
{
  const r = neutraliserGenre("un propriétaire attentif à ses moindres signaux.", 'Viva');
  assert(!r.match(/\battentif\b/), '"propriétaire attentif" éliminé');
  assert(r.includes('aux petits soins pour Viva'), '"propriétaire attentif" → "aux petits soins pour [nom]"');
}

// "toi (qui es)? attentif|attentive" → "[nom] a de la chance de t'avoir"
{
  const r = neutraliserGenre("toi qui es attentif à lui.", 'Viva');
  assert(!r.match(/\battentif\b/), '"toi qui es attentif" éliminé');
  assert(r.includes("Viva a de la chance de t'avoir"), '"toi qui es attentif" → "[nom] a de la chance de t\'avoir"');
}

// Le chien peut être décrit avec l'adjectif qui lui correspond — INCHANGÉ
{
  const r = neutraliserGenre("Dix est attentif à son environnement.", 'Dix');
  assert(r === "Dix est attentif à son environnement.", 'chien mâle "attentif" inchangé');
}
{
  const r = neutraliserGenre("Lola est attentive à ses jouets.", 'Lola');
  assert(r === "Lola est attentive à ses jouets.", 'chienne femelle "attentive" inchangée');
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

// "un propriétaire impliqué" sans adverbe — contexte propriétaire
{
  const r = neutraliserGenre("un propriétaire impliqué dans sa santé.", 'Viva');
  assert(!r.match(/\bimpliqué\b/), '"propriétaire impliqué" éliminé');
  assert(r.includes('aux petits soins pour Viva'), '"propriétaire impliqué" → "aux petits soins pour [nom]"');
}

// "toi qui es impliqué(e)" — contexte propriétaire
{
  const r = neutraliserGenre("toi qui es impliqué dans son quotidien.", 'Neuf');
  assert(!r.match(/\bimpliqué/), '"toi qui es impliqué" éliminé');
  assert(r.includes("tu t'y consacres pour Neuf"), '"toi qui es impliqué" → "tu t\'y consacres pour [nom]"');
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

// Impératifs "reste/sois attentif|attentive"
{
  const r = neutraliserGenre("Reste attentif aux signaux de Viva.", 'Viva');
  assert(!r.match(/\battentif\b/), '"reste attentif" (début de phrase) éliminé');
  assert(r.includes("garde un œil sur Viva"), '"reste attentif" (début de phrase) → "garde un œil sur [nom]"');
}
{
  const r = neutraliserGenre("Sois attentive à ses réactions.", 'Lola');
  assert(!r.match(/\battentiv/), '"sois attentive" éliminée');
  assert(r.includes("garde un œil sur Lola"), '"sois attentive" → "garde un œil sur [nom]"');
}
// "reste attentif" sur le chien (descriptif) → inchangé
{
  const r = neutraliserGenre("Ton chien reste attentif à son environnement.", 'Viva');
  assert(r === "Ton chien reste attentif à son environnement.", 'chien "reste attentif" inchangé (descriptif)');
}

// "[NomChien], tu..." en tête de phrase → "Tu..."
{
  const r = neutraliserGenre("Quatorze, tu as là un chien remarquable.", 'Quatorze');
  assert(!r.startsWith('Quatorze,'), '"NomChien, tu..." ne commence plus par le prénom');
  assert(r.startsWith('Tu'), '"NomChien, tu..." → commence par "Tu"');
}
{
  const r = neutraliserGenre("Un rapport complet. Lola, tu peux être fière.", 'Lola');
  assert(!r.includes('Lola, tu'), '"NomChien, tu" après point éliminé');
  assert(r.includes('. Tu peux être fière.'), '"NomChien, tu..." → "Tu..." après point');
}

// Null / vide — pas de crash
assert(neutraliserGenre(null) === null, 'null → null');
assert(neutraliserGenre('') === '', 'vide → vide');

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
