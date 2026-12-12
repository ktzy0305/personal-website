/**
 * Deterministic text helpers for keyword search. No React, no WebMCP.
 */

const STOPWORDS = new Set([
  "a", "an", "and", "any", "as", "at", "by", "for", "from", "has", "have",
  "in", "into", "is", "of", "on", "or", "the", "to", "with", "work", "worked",
  "working", "experience", "experiences",
]);

/**
 * Lowercase, strip diacritics and collapse punctuation/whitespace to single
 * spaces. "+" and "#" survive so that "C++" and "C#" stay distinguishable.
 */
export function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();
}

/** Normalized form with all spaces removed: "Vue.js" and "VueJS" → "vuejs". */
export function compact(value: string): string {
  return normalize(value).replace(/ /g, "");
}

/** Light, predictable stemming: drop a plural "s" from longer words. */
function stem(token: string): string {
  return token.length > 3 && token.endsWith("s") && !token.endsWith("ss")
    ? token.slice(0, -1)
    : token;
}

/** Unique, stemmed, stopword-free tokens in first-seen order. */
export function tokenize(value: string): string[] {
  const seen = new Set<string>();
  for (const raw of normalize(value).split(" ")) {
    if (!raw || STOPWORDS.has(raw)) continue;
    seen.add(stem(raw));
  }
  return [...seen];
}

/** Whether `phrase` occurs in `text` on word boundaries (both normalized). */
export function containsPhrase(text: string, phrase: string): boolean {
  const t = normalize(text);
  const p = normalize(phrase);
  if (!p) return false;
  return ` ${t} `.includes(` ${p} `);
}

/** Two labels refer to the same thing ignoring case, punctuation and spacing. */
export function sameLabel(a: string, b: string): boolean {
  const ca = compact(a);
  return ca.length > 0 && ca === compact(b);
}

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

/**
 * Sortable number for dates like "April 2026" / "Jun 2023" (year * 12 + month).
 * "Present" sorts after everything. Unparseable values sort first.
 */
export function dateRank(value: string): number {
  const v = normalize(value);
  if (v === "present") return Number.MAX_SAFE_INTEGER;
  const match = v.match(/^([a-z]+)\s+(\d{4})$/);
  if (!match) return 0;
  const month = MONTHS.indexOf(match[1].slice(0, 3));
  return Number(match[2]) * 12 + Math.max(month, 0);
}
