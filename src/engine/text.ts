/** Small text helpers shared by the number table, glossary and parser. */

/** Strip nukta and zero-width marks, fold chandrabindu into anusvara so spelling variants match. */
export function normDeva(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[​-‍﻿]/g, '')
    .replace(/़/g, '')
    .replace(/ँ/g, 'ं')
}

/**
 * Lowercase, Devanagari digits to ASCII, punctuation removed (decimals and `/` kept),
 * commas kept as their own token so callers can find clause boundaries.
 */
export function normalizeText(input: string): string {
  let t = normDeva(input.toLowerCase())
  t = t.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966))
  t = t.replace(/(\d)\s*-\s*(\d)/g, '$1/$2')
  // height written as 5'2" or 5’2 or 5' : feet and inches, before the quote marks are dropped
  t = t.replace(/(?<![\d.])([4-6])\s*['’′]\s*(\d{1,2})\s*(?:"|”|″|'')?/g, '$1 feet $2 inches ')
  t = t.replace(/(?<![\d.])([4-6])\s*['’′](?![\d])/g, '$1 feet ')
  t = t.replace(/(\d)\.(\d)/g, '$1\u0001$2')
  t = t.replace(/[.!?;:()"'“”‘’।|\-_*]/g, ' ')
  t = t.replace(/\u0001/g, '.')
  t = t.replace(/\s*\/\s*/g, '/')
  t = t.replace(/,/g, ' , ')
  return t.replace(/\s+/g, ' ').trim()
}

/** Remove commas (for matching that ignores clause boundaries). */
export const noCommas = (t: string) => t.replace(/ , /g, ' ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim()

/** Normalise a list of glossary phrases the same way input text is normalised. */
export const N = (xs: string[]): string[] =>
  xs.map((x) => (x.endsWith('*') ? `${normalizeText(x.slice(0, -1))}*` : normalizeText(x)))

/**
 * True if any phrase occurs in `text` on word boundaries.
 * A phrase ending in `*` matches any word that starts with it.
 */
export function hasAny(text: string, phrases: string[]): boolean {
  const padded = ` ${text} `
  return phrases.some((p) =>
    p.endsWith('*') ? padded.includes(` ${p.slice(0, -1)}`) : padded.includes(` ${p} `),
  )
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Text around the first keyword hit: up to `before` words ahead of it and `after` words after,
 * never crossing a comma. Returns null if no keyword is present.
 */
export function windowAround(
  text: string,
  keywords: string[],
  before = 3,
  after = 6,
): { all: string; after: string } | null {
  const kw = keywords.map((k) => escapeRe(k).replace(/ /g, '\\s+')).join('|')
  const re = new RegExp(
    `((?:[^\\s,]+\\s+){0,${before}})(?<=^|\\s)(?:${kw})(?=\\s|,|$)((?:\\s+[^\\s,]+){0,${after}})`,
    'u',
  )
  const m = text.match(re)
  if (!m) return null
  const pre = (m[1] ?? '').trim()
  const post = (m[2] ?? '').trim()
  return { all: `${pre} ${post}`.trim(), after: post }
}
