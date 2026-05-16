/**
 * @aplo/bank-parsers — модульный парсер банковских выписок.
 * Public API: parseBankStatement + связанные типы.
 */

export {
  parseBankStatement,
  detectFormat,
  extractMetaFromRows,
} from './parser.js'

export type {
  BankTransactionRow,
  ParseResult,
  ParseError,
} from './parser.js'

export {
  BANK_PARSERS,
  detectAndParse,
} from './banks/index.js'

export type {
  BankParser,
  BankMeta,
  DetectAndParseResult,
} from './types.js'

// Individual bank parsers (для добавления в свой registry / тестирования)
export { sberBusinessParser } from './banks/sber-business.js'
export { alfaParser } from './banks/alfa.js'
export { vtbParser } from './banks/vtb.js'
export { tinkoffParser } from './banks/tinkoff.js'
export { oneCParser } from './banks/one-c.js'
export { genericParser } from './banks/generic.js'
