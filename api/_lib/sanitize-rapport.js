'use strict';

const ALLOWED_TAGS = new Set(['h2','h3','p','ul','ol','li','strong','em','br']);

// ── Filtre post-génération : vocabulaire médical interdit ─────────────────────
// Retire les phrases affirmatives contenant des termes thérapeutiques interdits.
// Remplace "complément(s) alimentaire(s)" → "aliment(s) complémentaire(s)".
// Même mécanique que filtrerComplementsRetires (complements.js).
const VOCAB_INTERDIT_PATTERNS = [
  /\bnaturopathie\b/i,
  /gu[eé]rir?\b/i,
  /gu[eé]rison\b/i,
  /\bsoigner\b/i,
  /\bsoulager\b/i,
  /hypoallerg[eé]nique\b/i,
  /anti-inflammatoire\b/i,
  /r[eé]gime\s+r[eé]nal\b/i,
  /pr[eé]venir\s+(la|sa|son|une|les)\s+maladie/i,
  /pr[eé]vention\s+(de\s+)?(la|des|une)\s+maladie/i,
  /parfaitement\s+[eé]quilibr[eé]/i,
];
const NEGATIFS_VOCAB = /\b(pas|jamais|ni|aucun[e]?|sans|exclu|interdit)\b/i;

function filtrerVocabInterdit(texte) {
  if (!texte || typeof texte !== 'string') return texte;

  // 1. Remplacement "complément(s) alimentaire(s)" → "aliment(s) complémentaire(s)"
  let result = texte
    .replace(/\bcompléments\s+alimentaires\b/gi, 'aliments complémentaires')
    .replace(/\bcomplément\s+alimentaire\b/gi,  'aliment complémentaire');

  // 2. Suppression des phrases affirmatives contenant du vocabulaire médical interdit
  let modifie = false;
  for (const pattern of VOCAB_INTERDIT_PATTERNS) {
    const phraseRe = new RegExp(`[^.\\n]*${pattern.source}[^.\\n]*\\.?\\s*`, 'gi');
    result = result.replace(phraseRe, (match) => {
      if (NEGATIFS_VOCAB.test(match)) return match;
      modifie = true;
      console.warn(`[vocab] retiré du texte généré : "${match.trim().slice(0, 100)}"`);
      return '';
    });
  }

  if (modifie) result = result.replace(/\n{3,}/g, '\n\n').trim();
  return result;
}

function stripEmojis(str) {
  return String(str || '')
    .replace(/\p{Extended_Pictographic}[\u{FE0E}\u{FE0F}\u{20E3}\u{1F3FB}-\u{1F3FF}\u{200D}]*/gu, '')
    .replace(/[\u{FE0E}\u{FE0F}\u{200D}]/gu, '');
}

function sanitizeRapportHtml(html) {
  if (!html) return '';
  let s = String(html);
  // Strip script/style/iframe blocks entirely (including inner content)
  s = s.replace(/<(script|style|iframe)[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  // For remaining tags: keep allowed ones, drop the rest (text content survives)
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g, (_m, slash, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    // Strip on* event handlers
    attrs = attrs.replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '');
    // Strip javascript: href/src (quoted and unquoted)
    attrs = attrs.replace(/(?:href|src)\s*=\s*"javascript:[^"]*"/gi, '');
    attrs = attrs.replace(/(?:href|src)\s*=\s*'javascript:[^']*'/gi, '');
    attrs = attrs.replace(/(?:href|src)\s*=\s*javascript:[^\s>]*/gi, '');
    return `<${slash}${tag}${attrs}>`;
  });
  return s;
}

module.exports = { sanitizeRapportHtml, stripEmojis, filtrerVocabInterdit };
