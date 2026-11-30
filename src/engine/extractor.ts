import type { Extracted, ExtractContext } from '../domain/types'
import { parse } from './parser'

/**
 * Turns an utterance into extracted fields.
 *
 * Plan 1: rule-based parser only. Plan 3 adds an optional hook here that calls `/api/extract`
 * when the server reports an LLM key, validates the result, and falls back to the parser
 * (the parser also fills any gaps the LLM left).
 */
export async function extract(text: string, ctx: ExtractContext): Promise<Extracted> {
  return parse(text, { expected: ctx.expected, allowName: ctx.allowName })
}
