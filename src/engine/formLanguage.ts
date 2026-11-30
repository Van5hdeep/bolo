/**
 * The visit record is written in the language chosen for the form (English by default),
 * whatever language she speaks. Fixed answers (symptoms, referral, TT doses) are shown
 * through the form's own labels; what is left are names and the free-text note.
 */
import { translit } from '../domain/matchBeneficiary'

const DEVANAGARI = /[ऀ-ॿ]/
/** Letters in any script other than Latin. */
export const hasNonLatinLetters = (text: string): boolean => /[^\p{Script=Latin}\P{L}]/u.test(text)
const onlyDevanagariOrLatin = (text: string): boolean => !/[^\p{Script=Latin}\p{Script=Devanagari}\P{L}\p{M}]/u.test(text)

/**
 * A Hindi or Marathi name in Latin letters the way it is usually written: सुनीता देवी is
 * Sunita Devi, रमेश यादव is Ramesh Yadav. Names in other scripts come back unchanged.
 */
export function latinName(name: string): string {
  if (!DEVANAGARI.test(name) || !onlyDevanagariOrLatin(name)) return name
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (!DEVANAGARI.test(word)) return word
      let t = translit(word).toLowerCase()
      // the spoken name has no final "a" after a consonant: Ramesh, not Ramesha
      if (/[^aeiou]a$/.test(t)) t = t.slice(0, -1)
      t = t.replace(/aa/g, 'a').replace(/ee/g, 'i')
      return t.charAt(0).toUpperCase() + t.slice(1)
    })
    .join(' ')
}
