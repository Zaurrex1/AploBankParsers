/**
 * bank-parsers/index.ts — registry and auto-detect entry point
 *
 * Usage:
 *   import { detectAndParse } from '@/lib/bank-parsers'
 *   const { parser, bankName, rows } = detectAndParse(rawRows, meta)
 *
 * Order matters: specific parsers must come before the generic fallback.
 * The first parser whose detect() returns true wins.
 */

import { sberBusinessParser } from './sber-business.js'
import { alfaParser }         from './alfa.js'
import { vtbParser }          from './vtb.js'
import { tinkoffParser }      from './tinkoff.js'
import { oneCParser }         from './one-c.js'
import { genericParser }      from './generic.js'

import type { BankMeta, DetectAndParseResult } from '../types.js'

// Re-export types for consumers
export type { BankParser, BankMeta, DetectAndParseResult } from '../types.js'

/**
 * Ordered list of all registered bank parsers.
 * Specific parsers are listed first; generic fallback is last.
 */
export const BANK_PARSERS = [
  sberBusinessParser,
  alfaParser,
  vtbParser,
  tinkoffParser,
  oneCParser,
  genericParser,  // fallback — detect() always returns true
] as const

/**
 * Detect the bank format and parse rawRows into transactions.
 *
 * Iterates BANK_PARSERS in order; calls detect() on each.
 * The first match runs parse() and returns the result.
 * If no parser matches (shouldn't happen — generic is the catch-all),
 * returns { parser: null, bankName: null, rows: [] }.
 */
export function detectAndParse(
  rawRows: unknown[][],
  meta: BankMeta,
): DetectAndParseResult {
  for (const p of BANK_PARSERS) {
    if (p.detect(rawRows)) {
      const rows = p.parse(rawRows, meta)
      return { parser: p.id, bankName: p.bankName, rows }
    }
  }
  return { parser: null, bankName: null, rows: [] }
}
