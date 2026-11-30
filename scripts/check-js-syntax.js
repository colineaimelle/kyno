// scripts/check-js-syntax.js
// Extrait les blocs <script> inline de toutes les pages .html et vérifie
// leur syntaxe avec `node --check`. Sort avec code 1 si une erreur est trouvée.
//
// Lancement :
//   node scripts/check-js-syntax.js

'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

// Pages à vérifier (exclure les maquettes et .bak)
const htmlFiles = fs.readdirSync(ROOT)
  .filter(f => f.endsWith('.html') && !f.startsWith('maquette-') && !f.endsWith('.bak'))
  .map(f => path.join(ROOT, f));

let totalBlocks = 0;
let errors = 0;

for (const file of htmlFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);

  // Extrait tous les blocs <script> sans attribut src
  const re = /<script(?:\s+(?!src)[^>]*)?>([^]*?)<\/script>/gi;
  let match;
  let blockIndex = 0;

  while ((match = re.exec(content)) !== null) {
    const js = match[1].trim();
    if (!js) continue;
    blockIndex++;
    totalBlocks++;

    // Écrit dans un fichier temporaire
    const tmp = path.join(os.tmpdir(), `kyno_syntax_${Date.now()}_${blockIndex}.js`);
    fs.writeFileSync(tmp, js, 'utf8');

    try {
      execSync(`node --check "${tmp}"`, { stdio: 'pipe' });
    } catch (e) {
      errors++;
      const stderr = e.stderr ? e.stderr.toString().trim() : '';
      // Remplace le chemin temporaire par le nom du fichier source
      const msg = stderr.replace(tmp, `${rel} (bloc ${blockIndex})`);
      console.error(`ERREUR  ${rel} — bloc <script> n°${blockIndex}`);
      console.error(msg);
      console.error('');
    } finally {
      fs.unlinkSync(tmp);
    }
  }
}

console.log(`\n${totalBlocks} bloc(s) <script> vérifiés dans ${htmlFiles.length} fichier(s).`);

if (errors > 0) {
  console.error(`${errors} erreur(s) de syntaxe détectée(s). Corrige avant de pousser.\n`);
  process.exit(1);
} else {
  console.log('Syntaxe OK — aucune erreur.\n');
}
