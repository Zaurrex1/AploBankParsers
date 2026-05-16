/**
 * @aplo/bank-parsers — main parser entry point.
 *
 * Handles:
 *   - File format detection (xlsx / csv / unsupported)
 *   - Reading buffer → rawRows (XLSX or CSV)
 *   - Meta extraction from header rows
 *   - Delegating to bank-specific parsers via detectAndParse()
 *
 * Bank-specific logic lives in ./bank-parsers/.
 * Add a new bank: create src/lib/bank-parsers/<bank>.ts, register in index.ts.
 */

import * as XLSX from 'xlsx'
import { detectAndParse } from './banks/index.js'
import type { BankTransactionRow } from './types.js'
export type { BankTransactionRow } from './types.js'

export interface ParseResult {
  rows: BankTransactionRow[]
  /** Total rows parsed (including skipped) */
  totalRows: number
  /** Rows skipped due to parse errors */
  skippedRows: number
  /** Detected bank name from header rows (best-effort) */
  bankName: string | null
  /** Detected account number (best-effort) */
  accountNumber: string | null
  /** Detected period from/to (best-effort) */
  periodFrom: Date | null
  periodTo: Date | null
  /** Format used for parsing */
  format: 'xlsx' | 'csv'
  /**
   * Bank-specific format that was recognized.
   * Matches BankParser.id from the matched parser (e.g. 'sber-business', 'generic').
   * null = no parser matched (should not happen — generic is always last).
   */
  recognizedFormat?: string | null
}

export type ParseError = {
  type: 'unsupported_format' | 'parse_error' | 'no_data'
  message: string
}

// ─── Meta extraction (best-effort from first rows) ────────────────────────────

/**
 * Scans the first 10 rows for bank name, account number, and period dates.
 * All fields are best-effort — missing data is returned as null.
 *
 * NOTE: parseDate is duplicated here (not imported from helpers) to keep
 * this module self-contained for CSV meta extraction.
 */
export function extractMetaFromRows(rows: unknown[][]): {
  bankName: string | null
  accountNumber: string | null
  periodFrom: Date | null
  periodTo: Date | null
} {
  let bankName: string | null = null
  let accountNumber: string | null = null
  let periodFrom: Date | null = null
  let periodTo: Date | null = null

  const header = rows.slice(0, 10)

  for (const row of header) {
    for (const cell of row) {
      if (typeof cell !== 'string') continue
      const s = cell.trim()

      // Bank name
      if (!bankName && /банк|bank/i.test(s) && s.length > 4 && s.length < 100) {
        bankName = s
      }

      // Account number — 20 digit account
      if (!accountNumber) {
        const accMatch = s.match(/\b\d{20}\b/)
        if (accMatch) accountNumber = `****${accMatch[0].slice(-4)}`
      }

      // Period range on one line: "01.01.2024 - 31.01.2024"
      const periodMatch = s.match(/(\d{2}\.\d{2}\.\d{4})\s*[-–—по]+\s*(\d{2}\.\d{2}\.\d{4})/)
      if (periodMatch) {
        periodFrom = parseDateSimple(periodMatch[1])
        periodTo   = parseDateSimple(periodMatch[2])
      }

      if (!periodFrom && /с[:\s]/i.test(s)) {
        const m = s.match(/\d{2}\.\d{2}\.\d{4}/)
        if (m) periodFrom = parseDateSimple(m[0])
      }
      if (!periodTo && /по[:\s]/i.test(s)) {
        const m = s.match(/\d{2}\.\d{2}\.\d{4}/)
        if (m) periodTo = parseDateSimple(m[0])
      }
    }
  }

  return { bankName, accountNumber, periodFrom, periodTo }
}

/** Minimal DD.MM.YYYY parser used only for meta extraction */
function parseDateSimple(raw: string): Date | null {
  const m = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  if (!m) return null
  const date = new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]))
  return isNaN(date.getTime()) ? null : date
}

// ─── CSV utilities ────────────────────────────────────────────────────────────

/**
 * Minimal CSV line parser — handles comma and semicolon delimiters,
 * double-quoted fields, basic UTF-8.
 */
function parseCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current)
  return fields.map((f) => f.trim())
}

/**
 * Convert CSV text to array-of-arrays (rawRows).
 * Returns { rawRows, delimiter }.
 */
function csvToRawRows(text: string): { rawRows: string[][]; delimiter: string } {
  const lines = text.split(/\r?\n/)
  const sampleLine = lines.find((l) => l.includes(';') || l.includes(',')) ?? lines[0] ?? ''
  const delimiter =
    (sampleLine.match(/;/g) ?? []).length > (sampleLine.match(/,/g) ?? []).length
      ? ';'
      : ','
  const rawRows = lines
    .filter((l) => l.trim() !== '')
    .map((l) => parseCsvLine(l, delimiter))
  return { rawRows, delimiter }
}

// ─── XLSX / CSV parsers ───────────────────────────────────────────────────────

function parseXlsx(buffer: Buffer): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false, raw: true })
  if (!workbook.SheetNames.length) {
    throw { type: 'no_data', message: 'Excel-файл не содержит листов' } as ParseError
  }

  // Парсим ВСЕ листы (СберБизнес может иметь 2+ счёта в разных листах).
  // Игнорим вспомогательные листы вида "operations*" (печатные формы платежек,
  // не структурированные данные транзакций).
  const allRows: BankTransactionRow[] = []
  let firstMeta: ReturnType<typeof extractMetaFromRows> | null = null
  let totalDataRows = 0
  const recognizedFormats = new Set<string>()
  const bankNames = new Set<string>()

  for (const sheetName of workbook.SheetNames) {
    if (/^operations/i.test(sheetName)) continue  // skip platezhki
    const sheet = workbook.Sheets[sheetName]
    if (!sheet) continue
    const rawRows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null })
    if (rawRows.length === 0) continue

    const meta = extractMetaFromRows(rawRows)
    if (!firstMeta) firstMeta = meta

    const detected = detectAndParse(rawRows, meta)
    if (detected.parser) recognizedFormats.add(detected.parser)
    if (detected.bankName) bankNames.add(detected.bankName)

    // Шифт rowIndex чтобы между листами не конфликтовали
    const offset = totalDataRows
    for (const r of detected.rows) {
      allRows.push({ ...r, rowIndex: offset + r.rowIndex })
    }
    totalDataRows += Math.max(rawRows.length - 1, 0)
  }

  const meta = firstMeta ?? { bankName: null, accountNumber: null, periodFrom: null, periodTo: null }
  const skippedRows = Math.max(totalDataRows - allRows.length, 0)
  // Приоритет: специфичный парсер > generic. Если хоть один лист sber-business — это и есть формат.
  const recognized = [...recognizedFormats].find((f) => f !== 'generic') ?? [...recognizedFormats][0] ?? null

  return {
    rows:             allRows,
    totalRows:        totalDataRows,
    skippedRows,
    ...meta,
    bankName:         meta.bankName ?? (recognized !== 'generic' ? [...bankNames][0] ?? null : null),
    format:           'xlsx',
    recognizedFormat: recognized,
  }
}

function parseCsv(text: string): ParseResult {
  const { rawRows } = csvToRawRows(text)
  const meta = extractMetaFromRows(rawRows)

  const detected = detectAndParse(rawRows, meta)

  // For CSV line count: count non-empty lines minus header rows
  // (generic parser skips 1 header row + empty lines, others may vary)
  const totalRows   = Math.max(rawRows.length - 1, 0)
  const skippedRows = Math.max(totalRows - detected.rows.length, 0)

  return {
    rows:             detected.rows,
    totalRows,
    skippedRows,
    ...meta,
    bankName:         meta.bankName ?? (detected.parser !== 'generic' ? detected.bankName : null),
    format:           'csv',
    recognizedFormat: detected.parser,
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Detect file format from name and optional mime type.
 */
export function detectFormat(
  filename: string,
  mimeType?: string,
): 'xlsx' | 'csv' | 'unsupported' {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  if (['xlsx', 'xls'].includes(ext)) return 'xlsx'
  if (ext === 'csv') return 'csv'
  if (mimeType?.includes('spreadsheet') || mimeType?.includes('excel')) return 'xlsx'
  if (mimeType?.includes('csv') || mimeType?.includes('text/plain')) return 'csv'
  return 'unsupported'
}

/**
 * Parse a bank statement file buffer.
 *
 * @param buffer   — raw file bytes
 * @param filename — original filename (used for format detection)
 * @param mimeType — MIME type (optional, fallback for format detection)
 * @returns ParseResult or throws ParseError
 */
export function parseBankStatement(
  buffer: Buffer,
  filename: string,
  mimeType?: string,
): ParseResult {
  const format = detectFormat(filename, mimeType)

  if (format === 'unsupported') {
    throw {
      type: 'unsupported_format',
      message: `Формат файла не поддерживается: ${filename}. Поддерживаются: xlsx, xls, csv`,
    } as ParseError
  }

  try {
    if (format === 'xlsx') {
      return parseXlsx(buffer)
    } else {
      const text = buffer.toString('utf-8')
      return parseCsv(text)
    }
  } catch (err) {
    // Re-throw ParseError objects as-is
    if (err && typeof err === 'object' && 'type' in err) throw err

    throw {
      type: 'parse_error',
      message: `Ошибка парсинга файла: ${err instanceof Error ? err.message : String(err)}`,
    } as ParseError
  }
}
