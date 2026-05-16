/**
 * bank-parsers/vtb.ts — ВТБ stub
 *
 * Not yet implemented. detect() returns false until a real statement
 * file from ВТБ Бизнес is available for analysis.
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'

export const vtbParser: BankParser = {
  id: 'vtb',
  bankName: 'Банк ВТБ',

  detect(_rawRows: unknown[][]): boolean {
    // TODO: реализовать. Детекция: первые 20 строк содержат
    // «Банк ВТБ» / «ВТБ» / «VTB» / «БАНК ВТБ (ПАО)»
    // Пример паттерна:
    //   rawRows.slice(0, 20).some(r =>
    //     r.map(c => String(c ?? '')).join(' ').match(/БАНК\s*ВТБ|ВТБ\s*\(ПАО\)/i)
    //   )
    return false
  },

  parse(_rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // TODO: реализовать. Формат ВТБ Бизнес Онлайн —
    // структуру надо посмотреть на реальном файле.
    // Предположительно: стандартный XLSX с заголовком на первой строке,
    // колонки «Дата» / «Дебет» / «Кредит» / «Контрагент» / «Назначение».
    return []
  },
}
