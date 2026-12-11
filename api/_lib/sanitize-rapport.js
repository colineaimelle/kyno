'use strict';

const ALLOWED_TAGS = new Set(['h2','h3','p','ul','ol','li','strong','em','br']);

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

module.exports = { sanitizeRapportHtml };
