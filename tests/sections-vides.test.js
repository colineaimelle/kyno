'use strict';

// Tests de detecterSectionsVides(markdown)

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { console.log(`  ✓  ${msg}`); passed++; }
  else       { console.error(`  ✗  ${msg}`); failed++; }
}

function detecterSectionsVides(markdown) {
  if (!markdown) return true;
  const sections = markdown.split(/^## /m);
  for (let i = 1; i < sections.length; i++) {
    const hasContent = sections[i].split('\n').slice(1).some(l => l.trim().length > 0);
    if (!hasContent) return true;
  }
  return false;
}

console.log('\n=== detecterSectionsVides ===\n');

// Rapport complet (toutes sections avec contenu)
{
  const md = [
    '## 1. Viva, championne\n\nVoici le portrait de Viva.',
    '## 2. Son profil en un coup d\'œil\n\nLabrador retriever, 4 ans.',
  ].join('\n\n');
  assert(!detecterSectionsVides(md), 'rapport complet → false');
}

// Section vide détectée (titre seul sans texte)
{
  const md = [
    '## 1. Dix, le petit grand costaud\n\n',
    '## 2. Son profil en un coup d\'œil\n\nChihuahua, 2 ans.',
  ].join('## ');
  assert(detecterSectionsVides(md), 'section 1 vide → true');
}

// Section vide au milieu
{
  const lines = [
    '## 1. Introduction\n\nTexte de présentation.',
    '## 2. Section vide',
    '## 3. Suite\n\nContenu de la suite.',
  ].join('\n\n');
  assert(detecterSectionsVides(lines), 'section vide au milieu → true');
}

// Dernière section vide
{
  const md = '## 1. Intro\n\nTexte.\n\n## 2. Fin\n\n';
  assert(detecterSectionsVides(md), 'dernière section vide → true');
}

// 12 sections toutes remplies
{
  const md = Array.from({ length: 12 }, (_, i) =>
    `## ${i + 1}. Titre ${i + 1}\n\nContenu de la section ${i + 1}.`
  ).join('\n\n');
  assert(!detecterSectionsVides(md), '12 sections remplies → false');
}

// Markdown vide ou null
{
  assert(detecterSectionsVides(''), 'chaîne vide → true');
  assert(detecterSectionsVides(null), 'null → true');
}

// Sections avec liste (pas de paragraphe, mais du contenu)
{
  const md = '## 1. Aliments interdits\n\n- Raisin\n- Chocolat\n- Xylitol\n\n## 2. À retenir\n\nBonne nutrition.';
  assert(!detecterSectionsVides(md), 'section avec liste → false');
}

// Section avec seulement des espaces = vide
{
  const md = '## 1. Intro\n\n   \n\n## 2. Suite\n\nTexte.';
  assert(detecterSectionsVides(md), 'section avec espaces seuls → true');
}

console.log(`\n${passed + failed} tests : ${passed} passés, ${failed} échoués\n`);
if (failed > 0) process.exit(1);
