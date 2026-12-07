// scripts/check-js-syntax.js
// 1. Vérifie la syntaxe de tous les fichiers .js (api/, scripts/).
// 2. Extrait les blocs <script> inline des pages .html et les vérifie aussi.
// Sort avec code 1 si une erreur est trouvée.
//
// Lancement :
//   node scripts/check-js-syntax.js

'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

let totalBlocks = 0;
let errors = 0;

// ── Helper : exécute node --check sur un fichier, rapporte les erreurs ────────

function checkFile(filePath, label) {
  totalBlocks++;
  try {
    execSync(`node --check "${filePath}"`, { stdio: 'pipe' });
  } catch (e) {
    errors++;
    const stderr = e.stderr ? e.stderr.toString().trim() : '';
    // Sur macOS, os.tmpdir() peut retourner un chemin symlinké (/var/…) tandis que
    // Node résout le chemin réel (/private/var/…). realpathSync garantit la correspondance.
    let realPath = filePath;
    try { realPath = fs.realpathSync(filePath); } catch {}
    const msg = stderr.replace(realPath, label);
    console.error(`ERREUR  ${label}`);
    console.error(msg);
    console.error('');
  }
}

// ── 1. Fichiers .js directs ───────────────────────────────────────────────────

const jsDirs = [
  path.join(ROOT, 'api'),
  path.join(ROOT, 'scripts'),
];

for (const dir of jsDirs) {
  if (!fs.existsSync(dir)) continue;
  const jsFiles = fs.readdirSync(dir)
    .filter(f => f.endsWith('.js') && !f.endsWith('.test.js'))
    .map(f => path.join(dir, f));
  for (const file of jsFiles) {
    checkFile(file, path.relative(ROOT, file));
  }
}

// ── 2. Blocs <script> inline dans les .html ───────────────────────────────────

const htmlFiles = fs.readdirSync(ROOT)
  .filter(f => f.endsWith('.html') && !f.startsWith('maquette-') && !f.endsWith('.bak'))
  .map(f => path.join(ROOT, f));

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

    const tmp = path.join(os.tmpdir(), `kyno_syntax_${Date.now()}_${blockIndex}.js`);
    fs.writeFileSync(tmp, js, 'utf8');
    try {
      checkFile(tmp, `${rel} (bloc ${blockIndex})`);
    } finally {
      try { fs.unlinkSync(tmp); } catch {}
    }
  }
}

// ── Résumé ───────────────────────────────────────────────────────────────────

console.log(`\n${totalBlocks} fichier(s)/bloc(s) vérifiés.`);

if (errors > 0) {
  console.error(`${errors} erreur(s) de syntaxe détectée(s). Corrige avant de pousser.\n`);
  process.exit(1);
} else {
  console.log('Syntaxe OK — aucune erreur.\n');
}
