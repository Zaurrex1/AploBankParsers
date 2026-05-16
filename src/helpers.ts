/**
 * bank-parsers/helpers.ts — shared utilities for all bank parser implementations
 *
 * parseAmount, parseDate, extractInn extracted from bank-statement-parser.ts
 * so each bank parser can import them without duplicating logic.
 */

import * as XLSX from 'xlsx'

// ─── Amount ───────────────────────────────────────────────────────────────────

/**
 * Parse amount — strips spaces, commas, currency signs; returns absolute number.
 * Returns null if not a valid number.
 */
export function parseAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null

  if (typeof value === 'number') {
    return isFinite(value) ? Math.abs(value) : null
  }

  const raw = String(value)
    .trim()
    .replace(/\s/g, '')        // spaces
    .replace(/,/g, '.')        // comma → dot
    .replace(/[^0-9.\-]/g, '') // strip non-numeric except dot/minus

  const n = parseFloat(raw)
  return isNaN(n) ? null : Math.abs(n)
}

// ─── Date ─────────────────────────────────────────────────────────────────────

/**
 * Parse a date from various formats encountered in Russian bank statements.
 * Supports: XLSX serial, DD.MM.YYYY, DD.MM.YY, YYYY-MM-DD, DD/MM/YYYY.
 * Returns null if parsing fails.
 *
 * NOTE: never uses toISOString() — dates are constructed via
 * new Date(year, month, day) to avoid UTC-offset issues.
 */
export function parseDate(value: unknown): Date | null {
  if (!value) return null

  // XLSX serial date (number)
  if (typeof value === 'number') {
    const d = XLSX.SSF.parse_date_code(value)
    if (d) {
      return new Date(d.y, d.m - 1, d.d, d.H ?? 0, d.M ?? 0, d.S ?? 0)
    }
    return null
  }

  if (typeof value !== 'string') return null

  const raw = value.trim()
  if (!raw) return null

  // DD.MM.YYYY or DD.MM.YY
  const dotMatch = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/)
  if (dotMatch) {
    const [, d, m, y] = dotMatch
    const year = parseInt(y) < 100 ? 2000 + parseInt(y) : parseInt(y)
    const date = new Date(year, parseInt(m) - 1, parseInt(d))
    if (!isNaN(date.getTime())) return date
  }

  // YYYY-MM-DD
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) {
    const [, y, m, d] = isoMatch
    const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d))
    if (!isNaN(date.getTime())) return date
  }

  // DD/MM/YYYY
  const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (slashMatch) {
    const [, d, m, y] = slashMatch
    const year = parseInt(y) < 100 ? 2000 + parseInt(y) : parseInt(y)
    const date = new Date(year, parseInt(m) - 1, parseInt(d))
    if (!isNaN(date.getTime())) return date
  }

  // Fallback to native Date parse (handles ISO-like strings)
  const fallback = new Date(raw)
  if (!isNaN(fallback.getTime())) return fallback

  return null
}

// ─── INN ──────────────────────────────────────────────────────────────────────

/**
 * Extract INN (10 or 12 digits) from a string value.
 * Returns null if not found.
 */
export function extractInn(value: unknown): string | null {
  if (!value) return null
  const s = String(value).replace(/\s/g, '')
  const match = s.match(/\d{10}|\d{12}/)
  return match ? match[0] : null
}
