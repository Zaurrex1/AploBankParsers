/**
 * bank-parsers/alfa.ts — Альфа-Банк stub
 *
 * Not yet implemented. detect() returns false until a real statement
 * file from Альфа-Бизнес Онлайн is available for analysis.
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'

export const alfaParser: BankParser = {
  id: 'alfa',
  bankName: 'Альфа-Банк',

  detect(_rawRows: unknown[][]): boolean {
    // TODO: реализовать. Детекция: первые 20 строк должны содержать
    // «АО АЛЬФА-БАНК» / «Альфа-Бизнес Онлайн» / «АЛЬФА-БАНК»
    // Пример паттерна:
    //   rawRows.slice(0, 20).some(r =>
    //     r.map(c => String(c ?? '')).join(' ').match(/АЛЬФА-БАНК|Альфа-Бизнес/i)
    //   )
    return false
  },

  parse(_rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // TODO: реализовать. Формат выгрузки из Альфа-Бизнес Онлайн —
    // структуру надо посмотреть на реальном файле.
    // Предположительно: строки с заголовком «Дата операции» / «Сумма»
    // и отдельная колонка «Вид операции» (Дебет/Кредит).
    return []
  },
}
