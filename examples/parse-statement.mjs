/**
 * Минимальный пример использования @aplo/bank-parsers.
 *
 * Запуск:
 *   node examples/parse-statement.mjs /path/to/sber-statement.xlsx
 */

import { readFile } from 'node:fs/promises'
import { parseBankStatement } from '../dist/index.js'

const file = process.argv[2]
if (!file) {
  console.error('Usage: node examples/parse-statement.mjs <path-to-xlsx>')
  process.exit(1)
}

const buffer = await readFile(file)
const result = parseBankStatement(buffer, file)

console.log(JSON.stringify({
  recognizedFormat: result.recognizedFormat,
  bankName: result.bankName,
  accountNumber: result.accountNumber,
  periodFrom: result.periodFrom,
  periodTo: result.periodTo,
  transactions: result.rows.length,
  totalRows: result.totalRows,
  skippedRows: result.skippedRows,
}, null, 2))

console.log('\nFirst 5 transactions:')
for (const tx of result.rows.slice(0, 5)) {
  console.log(
    `  ${tx.txDate.toISOString().slice(0, 10)} ${tx.txType.padEnd(6)} ` +
    `${String(tx.amount).padStart(12)} ${(tx.counterparty || '').slice(0, 40)}`,
  )
}
