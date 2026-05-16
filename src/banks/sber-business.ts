/**
 * bank-parsers/sber-business.ts — СберБизнес (ПАО Сбербанк) parser
 *
 * Format: «ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ»
 * Header row ~14: «Дата проводки» | «Счет/Дебет» | «Счет/Кредит» |
 *                  «Сумма по дебету» | «Сумма по кредиту» | «Назначение платежа»
 * Sub-header row = header+1: «Дебет» / «Кредит» under the account columns.
 * Columns are sparse (positional), not name-matched generically.
 *
 * Migrated from bank-statement-parser.ts :: trySberBusinessFormat()
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'
import { parseDate, parseAmount } from '../helpers.js'

export const sberBusinessParser: BankParser = {
  id: 'sber-business',
  bankName: 'ПАО Сбербанк',

  detect(rawRows: unknown[][]): boolean {
    try {
      return rawRows.slice(0, 15).some((r) => {
        const s = (r as unknown[]).map((c) => (c == null ? '' : String(c))).join(' ')
        return /ПАО\s*СБЕРБАНК/i.test(s) || /ВЫПИСКА\s*ОПЕРАЦИЙ/i.test(s) || /СберБизнес/i.test(s)
      })
    } catch {
      return false
    }
  },

  parse(rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // Find header row — must contain «Дата проводки» AND «Сумма по дебету»
    let headerIdx = -1
    for (let i = 0; i < Math.min(rawRows.length, 30); i++) {
      const cells = (rawRows[i] as unknown[]).map((c) => (c == null ? '' : String(c)))
      const joined = cells.join('|').toLowerCase()
      if (/дата\s*проводки/.test(joined) && /сумма\s*по\s*дебету/.test(joined)) {
        headerIdx = i
        break
      }
    }
    if (headerIdx < 0) return []

    const header = (rawRows[headerIdx] as unknown[]).map((c) =>
      (c == null ? '' : String(c)).trim().toLowerCase(),
    )

    const findCol = (re: RegExp): number => header.findIndex((h) => re.test(h))

    const COL_DATE      = findCol(/дата\s*проводки/)
    const COL_DEBIT_ACC = findCol(/^счет$/) >= 0 ? findCol(/^счет$/) : findCol(/счет/)
    const COL_DEBIT_AMT = findCol(/сумма\s*по\s*дебету/)
    const COL_CREDIT_AMT = findCol(/сумма\s*по\s*кредиту/)
    const COL_DESC      = findCol(/назначение\s*платежа/)
    const COL_DOC       = findCol(/№\s*документ/)

    // Sub-header row (headerIdx+1) contains «дебет»/«кредит» under account cols
    const subHeader = (rawRows[headerIdx + 1] as unknown[]).map((c) =>
      (c == null ? '' : String(c)).trim().toLowerCase(),
    )
    const COL_CREDIT_ACC = subHeader.findIndex((s) => s === 'кредит')

    if (COL_DATE < 0 || COL_DEBIT_AMT < 0 || COL_CREDIT_AMT < 0) return []

    const result: BankTransactionRow[] = []

    // Data starts at headerIdx + 2 (skip sub-header row)
    for (let i = headerIdx + 2; i < rawRows.length; i++) {
      const row = rawRows[i] as unknown[]
      if (!row || row.length === 0) continue

      // parseDate сама умеет работать с number (XLSX serial date) и string.
      // НЕ превращаем number→string — иначе ветка XLSX serial в parseDate не сработает,
      // и даты-числа из новых СберБизнес-выписок (где cell-format = number) не парсятся.
      const rawDate = row[COL_DATE]
      const txDate =
        typeof rawDate === 'string'
          ? parseDate(rawDate.trim())
          : parseDate(rawDate ?? null)
      if (!txDate) continue // totals / empty rows

      const debitStr  = row[COL_DEBIT_AMT]  == null ? '' : String(row[COL_DEBIT_AMT])
      const creditStr = row[COL_CREDIT_AMT] == null ? '' : String(row[COL_CREDIT_AMT])
      const debit  = parseAmount(debitStr)
      const credit = parseAmount(creditStr)

      let amount: number | null = null
      let txType: 'CREDIT' | 'DEBIT' = 'CREDIT'

      if (debit && debit > 0) {
        amount = debit
        txType = 'DEBIT'
      } else if (credit && credit > 0) {
        amount = credit
        txType = 'CREDIT'
      }
      if (amount === null || amount === 0) continue

      // Counterparty is the opposite side:
      // DEBIT (we pay out) → counterparty = Credit account column
      // CREDIT (we receive) → counterparty = Debit account column
      const cpCol = txType === 'DEBIT' ? COL_CREDIT_ACC : COL_DEBIT_ACC
      const cpRaw = cpCol >= 0 ? String(row[cpCol] ?? '') : ''
      // Cell format: "40817...\n7707083893\nООО \"Х\""
      const cpLines = cpRaw.split('\n').map((s) => s.trim()).filter(Boolean)
      const counterpartyInn = cpLines.find((l) => /^\d{10}$|^\d{12}$/.test(l)) ?? null
      const counterparty = cpLines.find((l) => !/^\d+$/.test(l) && !/^БИК/.test(l)) ?? null

      const desc   = COL_DESC >= 0 ? String(row[COL_DESC] ?? '').trim()  : null
      const docNum = COL_DOC  >= 0 ? String(row[COL_DOC]  ?? '').trim()  : null

      result.push({
        rowIndex: i,
        txDate,
        counterparty:    counterparty || null,
        counterpartyInn,
        description: desc
          ? (docNum ? `№${docNum} · ${desc}` : desc)
          : (docNum ? `№${docNum}` : null),
        amount,
        txType,
      })
    }

    return result
  },
}
