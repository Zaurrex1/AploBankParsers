/**
 * bank-parsers/tinkoff.ts — Тинькофф Бизнес stub
 *
 * Not yet implemented. detect() returns false until a real statement
 * file from Тинькофф Бизнес is available for analysis.
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'

export const tinkoffParser: BankParser = {
  id: 'tinkoff',
  bankName: 'Тинькофф Бизнес',

  detect(_rawRows: unknown[][]): boolean {
    // TODO: реализовать. Детекция: первые 20 строк содержат
    // «Тинькофф» / «Tinkoff» / «АО «Тинькофф Банк»» / «T-Банк»
    // Пример паттерна:
    //   rawRows.slice(0, 20).some(r =>
    //     r.map(c => String(c ?? '')).join(' ').match(/Тинькофф|Tinkoff|T-Банк/i)
    //   )
    return false
  },

  parse(_rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // TODO: реализовать. Тинькофф выгружает CSV/XLSX с заголовком:
    // «Дата операции» / «Дата платежа» / «Статус» / «Операция» /
    // «Сумма платежа» / «Валюта» / «Сумма в валюте счёта» / «Категория» /
    // «MCC» / «Описание» / «Бонусы (начислено)» / «Бонусы (списано)» / «Округление»
    // Тип: «Пополнение» = CREDIT, «Покупка» / «Перевод» = DEBIT
    return []
  },
}
