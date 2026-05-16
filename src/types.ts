/**
 * @aplo/bank-parsers — shared types
 */

/** Parsed transaction row — universal shape independent of bank format */
export interface BankTransactionRow {
  /** 0-based row index in the source file */
  rowIndex: number
  /** Transaction date (parsed from various date formats) */
  txDate: Date
  /** Counterparty name (контрагент) */
  counterparty: string | null
  /** Counterparty INN (ИНН) — 10 or 12 digits */
  counterpartyInn: string | null
  /** Payment purpose / description (назначение платежа) */
  description: string | null
  /** Amount (always positive; txType determines direction) */
  amount: number
  /** Transaction type: CREDIT (зачисление/приход) or DEBIT (списание/расход) */
  txType: 'CREDIT' | 'DEBIT'
}

/** Meta extracted from header rows of the statement */
export interface BankMeta {
  bankName: string | null
  accountNumber: string | null
  periodFrom: Date | null
  periodTo: Date | null
}

/**
 * Contract for every bank-specific parser.
 * Each parser must implement detect() and parse() independently.
 * detect() is called first; parse() is only called when detect() returns true.
 */
export interface BankParser {
  /**
   * Unique slug — stored in DB as bank_statements.recognized_format.
   * Must be stable across releases (referenced in DB and API responses).
   */
  id: string

  /** Human-readable bank name shown in UI */
  bankName: string

  /**
   * Detect whether rawRows belong to this parser's format.
   * Should inspect only first 20-30 rows. Must NOT throw.
   * Returns false for any unexpected input.
   */
  detect(rawRows: unknown[][]): boolean

  /**
   * Parse rawRows into transactions.
   * Contract: only called when detect() returned true.
   * Returns empty array when the format is recognized but no transactions found
   * (e.g. statement with zero operations in the period — valid case).
   */
  parse(rawRows: unknown[][], meta: BankMeta): BankTransactionRow[]
}

/** Result from detectAndParse() */
export interface DetectAndParseResult {
  /** Parser slug that matched, or null if no parser matched */
  parser: string | null
  /** Human-readable bank name from matched parser, or null */
  bankName: string | null
  /** Parsed transaction rows */
  rows: BankTransactionRow[]
}
