/**
 * Smoke tests for sber-business parser
 *
 * Verifies that detect() and parse() work correctly on a minimal mock
 * that matches the СберБизнес «ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ» format.
 */

import { describe, it, expect } from 'vitest'
import { sberBusinessParser } from '../src/banks/sber-business'

// ─── Mock data ────────────────────────────────────────────────────────────────

/**
 * Minimal СберБизнес rawRows mock:
 *   Row 0: bank name
 *   Row 1-12: metadata / empty rows (omitted for brevity)
 *   Row 13: header — «Дата проводки» ... «Сумма по дебету» ... «Сумма по кредиту» ... «Назначение платежа»
 *   Row 14: sub-header — positional «Дебет» / «Кредит»
 *   Row 15+: data rows
 */
function makeSberRows(txRows: unknown[][]): unknown[][] {
  const prefixRows: unknown[][] = [
    ['ПАО СБЕРБАНК', null, null, null, null, null, null],
    ['', null, null, null, null, null, null],
    ['ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ', null, null, null, null, null, null],
    ...Array(10).fill([null, null, null, null, null, null, null]),
    // Header row (index 13)
    ['Дата проводки', 'Счет', '№ документа', 'Сумма по дебету', 'Сумма по кредиту', null, 'Назначение платежа'],
    // Sub-header (index 14)
    [null, 'Дебет', null, null, null, 'Кредит', null],
  ]
  return [...prefixRows, ...txRows]
}

// ─── detect() ─────────────────────────────────────────────────────────────────

describe('sberBusinessParser.detect', () => {
  it('returns true for rows containing ПАО СБЕРБАНК', () => {
    const rows = makeSberRows([])
    expect(sberBusinessParser.detect(rows)).toBe(true)
  })

  it('returns true for rows containing ВЫПИСКА ОПЕРАЦИЙ', () => {
    const rows: unknown[][] = [
      ['ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ'],
      ...Array(14).fill([null]),
    ]
    expect(sberBusinessParser.detect(rows)).toBe(true)
  })

  it('returns true for rows containing СберБизнес', () => {
    const rows: unknown[][] = [['СберБизнес выписка'], ...Array(14).fill([null])]
    expect(sberBusinessParser.detect(rows)).toBe(true)
  })

  it('returns false for unrelated rows', () => {
    const rows: unknown[][] = [
      ['Тинькофф Бизнес', 'Выписка', null],
      ['Дата', 'Сумма', 'Описание'],
    ]
    expect(sberBusinessParser.detect(rows)).toBe(false)
  })

  it('returns false for empty rows array', () => {
    expect(sberBusinessParser.detect([])).toBe(false)
  })
})

// ─── parse() ──────────────────────────────────────────────────────────────────

const dummyMeta = {
  bankName: 'ПАО Сбербанк',
  accountNumber: null,
  periodFrom: null,
  periodTo: null,
}

describe('sberBusinessParser.parse', () => {
  it('returns empty array when header row is missing', () => {
    const rows: unknown[][] = [
      ['ПАО СБЕРБАНК'],
      // no header row with «Дата проводки» + «Сумма по дебету»
    ]
    expect(sberBusinessParser.parse(rows, dummyMeta)).toEqual([])
  })

  it('parses a DEBIT transaction', () => {
    const txRow = ['15.01.2024', null, '123', '50000', null, null, 'Оплата по договору 1']
    const rows = makeSberRows([txRow])
    const result = sberBusinessParser.parse(rows, dummyMeta)

    expect(result).toHaveLength(1)
    expect(result[0].txType).toBe('DEBIT')
    expect(result[0].amount).toBe(50000)
    expect(result[0].txDate.getFullYear()).toBe(2024)
    expect(result[0].txDate.getMonth()).toBe(0)  // January (0-indexed)
    expect(result[0].txDate.getDate()).toBe(15)
    expect(result[0].description).toContain('Оплата по договору 1')
  })

  it('parses a CREDIT transaction', () => {
    // col 4 = «Сумма по кредиту»
    const txRow = ['20.02.2024', null, '456', null, '100000', null, 'Поступление от клиента']
    const rows = makeSberRows([txRow])
    const result = sberBusinessParser.parse(rows, dummyMeta)

    expect(result).toHaveLength(1)
    expect(result[0].txType).toBe('CREDIT')
    expect(result[0].amount).toBe(100000)
  })

  it('skips rows with no valid date', () => {
    const rows = makeSberRows([
      ['ИТОГО', null, null, '999', null, null, null],
      ['01.03.2024', null, '789', '1000', null, null, 'Тест'],
    ])
    const result = sberBusinessParser.parse(rows, dummyMeta)
    expect(result).toHaveLength(1)
  })

  it('skips rows with zero amount', () => {
    const rows = makeSberRows([
      ['01.03.2024', null, '789', '0', '0', null, 'Нулевая'],
    ])
    const result = sberBusinessParser.parse(rows, dummyMeta)
    expect(result).toHaveLength(0)
  })

  it('returns empty array (recognized but no transactions) for header-only mock', () => {
    const rows = makeSberRows([])
    const result = sberBusinessParser.parse(rows, dummyMeta)
    expect(result).toEqual([])
  })
})
