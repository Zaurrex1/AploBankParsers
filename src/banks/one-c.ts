/**
 * bank-parsers/one-c.ts — выгрузка из 1С:Бухгалтерия stub
 *
 * Not yet implemented. detect() returns false until a real export
 * file from 1С:Бухгалтерия is available for analysis.
 */

import type { BankParser, BankMeta } from '../types.js'
import type { BankTransactionRow } from '../types.js'

export const oneCParser: BankParser = {
  id: 'one-c',
  bankName: '1С:Бухгалтерия',

  detect(_rawRows: unknown[][]): boolean {
    // TODO: реализовать. Выгрузка 1С обычно содержит в шапке:
    // «1С:Предприятие» / «1С:Бухгалтерия» / «Оборотно-сальдовая ведомость»
    // либо имеет специфичный формат таблицы с «Дата» / «Документ» / «Счет дебет» /
    // «Счет кредит» / «Сумма» / «Субконто Дт» / «Субконто Кт»
    // Пример паттерна:
    //   rawRows.slice(0, 20).some(r =>
    //     r.map(c => String(c ?? '')).join(' ').match(/1С:Предприятие|1С:Бухгалтерия/i)
    //   )
    return false
  },

  parse(_rawRows: unknown[][], _meta: BankMeta): BankTransactionRow[] {
    // TODO: реализовать. Форматы выгрузки из 1С сильно различаются в зависимости
    // от версии и настроек отчёта. Основные варианты:
    //   1. Оборотно-сальдовая ведомость по счёту 51/52
    //   2. Журнал проводок с отбором по счёту
    //   3. Прямая выгрузка банковской выписки через обработку
    // Нужен реальный файл для анализа структуры.
    return []
  },
}
