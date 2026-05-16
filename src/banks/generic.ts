/**
 * bank-parsers/generic.ts — Generic heuristic parser (fallback)
 *
 * Used when no bank-specific parser matches. Attempts to find header row
 * by pattern-matching column names (Russian/English) and infer
 * date / amount / counterparty columns positionally.
 *
 * Migrated from bank-statement-parser.ts :: parseXlsx() generic branch.
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'
import { parseDate, parseAmount, extractInn } from '../helpers.js'

// ─── Column name patterns ─────────────────────────────────────────────────────

const DATE_PATTERNS = [
  /дата/i,
  /date/i,
  /дата операции/i,
  /дата проводки/i,
  /дата транзакции/i,
  /transaction date/i,
]

const AMOUNT_PATTERNS = [
  /^сумма$/i,
  /^amount$/i,
  /сумма операции/i,
  /сумма транзакции/i,
  /^дебет$/i,
  /^кредит$/i,
  /^debit$/i,
  /^credit$/i,
]

const CREDIT_PATTERNS = [
  /приход/i,
  /зачисление/i,
  /^кредит$/i,
  /^credit$/i,
  /поступление/i,
]

const DEBIT_PATTERNS = [
  /расход/i,
  /списание/i,
  /^дебет$/i,
  /^debit$/i,
]

const COUNTERPARTY_PATTERNS = [
  /контрагент/i,
  /наименование контрагента/i,
  /плательщик/i,
  /получатель/i,
  /counterparty/i,
  /payee/i,
  /payer/i,
]

const INN_PATTERNS = [
  /^инн$/i,
  /инн контрагента/i,
  /inn/i,
  /tax id/i,
]

const DESCRIPTION_PATTERNS = [
  /назначение платежа/i,
  /назначение/i,
  /описание/i,
  /payment purpose/i,
  /description/i,
  /примечание/i,
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function matchPattern(header: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(header.trim()))
}

interface ColumnMap {
  date: string | null
  amount: string | null
  amountCredit: string | null
  amountDebit: string | null
  counterparty: string | null
  inn: string | null
  description: string | null
}

function detectColumns(headers: string[]): ColumnMap {
  const find = (patterns: RegExp[]) =>
    headers.find((h) => matchPattern(h, patterns)) ?? null

  return {
    date:          find(DATE_PATTERNS),
    amount:        find(AMOUNT_PATTERNS),
    amountCredit:  find(CREDIT_PATTERNS),
    amountDebit:   find(DEBIT_PATTERNS),
    counterparty:  find(COUNTERPARTY_PATTERNS),
    inn:           find(INN_PATTERNS),
    description:   find(DESCRIPTION_PATTERNS),
  }
}

function determineTxType(
  headers: string[],
  row: Record<string, unknown>,
  amount: number,
): 'CREDIT' | 'DEBIT' {
  const creditCol = headers.find((h) => matchPattern(h, CREDIT_PATTERNS))
  const debitCol  = headers.find((h) => matchPattern(h, DEBIT_PATTERNS))

  if (creditCol && debitCol) {
    const creditVal = parseAmount(row[creditCol])
    const debitVal  = parseAmount(row[debitCol])
    if (creditVal && creditVal > 0) return 'CREDIT'
    if (debitVal  && debitVal  > 0) return 'DEBIT'
  }

  const amountCol = headers.find((h) => matchPattern(h, AMOUNT_PATTERNS))
  if (amountCol) {
    const raw = row[amountCol]
    if (typeof raw === 'number' && raw < 0) return 'DEBIT'
    if (typeof raw === 'string') {
      const stripped = raw.trim().replace(/[^0-9.\-]/g, '')
      if (stripped.startsWith('-')) return 'DEBIT'
    }
  }

  const typeCol = headers.find((h) => /тип|вид операции|operation type/i.test(h))
  if (typeCol) {
    const val = String(row[typeCol] ?? '').toLowerCase()
    if (/приход|зачисление|кредит|credit|incoming/.test(val)) return 'CREDIT'
    if (/расход|списание|дебет|debit|outgoing/.test(val))   return 'DEBIT'
  }

  return amount >= 0 ? 'CREDIT' : 'DEBIT'
}

// ─── Generic parser ───────────────────────────────────────────────────────────

export const genericParser: BankParser = {
  id: 'generic',
  bankName: 'Неизвестный банк',

  detect(_rawRows: unknown[][]): boolean {
    // Generic parser is always the last resort — always returns true
    // so it acts as a fallback in the BANK_PARSERS registry.
    return true
  },

  parse(rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // Find header row — first row with ≥3 non-empty cells that contain
    // at least one date or amount column pattern
    let headerRowIndex = 0
    let headerRow: string[] = []

    for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
      const candidate = (rawRows[i] as unknown[])
        .map((c) => (c == null ? '' : String(c).trim()))
        .filter((c) => c !== '')

      if (candidate.length >= 3) {
        const hasDate   = candidate.some((c) => matchPattern(c, DATE_PATTERNS))
        const hasAmount = candidate.some((c) =>
          matchPattern(c, [...AMOUNT_PATTERNS, ...CREDIT_PATTERNS, ...DEBIT_PATTERNS]),
        )
        if (hasDate || hasAmount) {
          headerRowIndex = i
          headerRow = (rawRows[i] as unknown[]).map((c) =>
            (c == null ? '' : String(c).trim()),
          )
          break
        }
      }
    }

    if (headerRow.length === 0) {
      // Fallback: use first row
      headerRow = (rawRows[0] as unknown[])?.map((c) =>
        (c == null ? '' : String(c).trim()),
      ) ?? []
    }

    const cols = detectColumns(headerRow)
    const dataRows = rawRows.slice(headerRowIndex + 1)
    const result: BankTransactionRow[] = []

    dataRows.forEach((rawRow, idx) => {
      const row: Record<string, unknown> = {}
      headerRow.forEach((h, i) => {
        row[h] = (rawRow as unknown[])[i] ?? null
      })

      // Date
      const rawDate = cols.date ? row[cols.date] : (rawRow as unknown[])[0]
      const txDate  = parseDate(rawDate)
      if (!txDate) return

      // Amount
      let amount: number | null = null
      let txType: 'CREDIT' | 'DEBIT' = 'CREDIT'

      if (cols.amountCredit && cols.amountDebit) {
        const creditAmt = parseAmount(cols.amountCredit ? row[cols.amountCredit] : null)
        const debitAmt  = parseAmount(cols.amountDebit  ? row[cols.amountDebit]  : null)
        if (creditAmt && creditAmt > 0) { amount = creditAmt; txType = 'CREDIT' }
        else if (debitAmt && debitAmt > 0) { amount = debitAmt; txType = 'DEBIT' }
      } else if (cols.amount) {
        amount = parseAmount(row[cols.amount])
        txType = determineTxType(headerRow, row, amount ?? 0)
      }

      if (amount === null || amount === 0) return

      result.push({
        rowIndex: headerRowIndex + 1 + idx,
        txDate,
        counterparty: cols.counterparty
          ? (String(row[cols.counterparty] ?? '').trim() || null)
          : null,
        counterpartyInn: cols.inn ? extractInn(row[cols.inn]) : null,
        description: cols.description
          ? (String(row[cols.description] ?? '').trim() || null)
          : null,
        amount,
        txType,
      })
    })

    return result
  },
}
