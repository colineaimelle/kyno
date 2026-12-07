'use strict';
// Découvre et lance tous les *.test.js du projet (hors node_modules).
// Sort avec code 1 si au moins un fichier échoue.

const { execFileSync } = require('child_process');
const { execSync }     = require('child_process');
const path = require('path');
const fs   = require('fs');

const ROOT = path.resolve(__dirname, '..');

function findTests(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findTests(full, results);
    } else if (entry.name.endsWith('.test.js')) {
      results.push(full);
    }
  }
  return results;
}

const files = findTests(ROOT).sort();
let failed = 0;

for (const file of files) {
  const rel = path.relative(ROOT, file);
  process.stdout.write(`\n── ${rel} `);
  try {
    execFileSync(process.execPath, [file], { stdio: 'inherit' });
    process.stdout.write('\n');
  } catch {
    failed++;
  }
}

console.log(`\n${'─'.repeat(48)}`);
console.log(`${files.length} fichier(s) de tests  |  ${failed} échec(s)`);
if (failed > 0) process.exit(1);
