# @aplo/bank-parsers

Модульный парсер банковских выписок РФ (`.xlsx` / `.csv`) с pluggable bank-specific детекторами.
Унифицированный output — единая структура транзакций независимо от банка.

Создан для сервиса арбитражного управляющего (банкротство, ФЗ-127) — для анализа выписок должника и выявления подозрительных операций. Подходит для любых fintech / aml / accounting проектов.

## Возможности

- ✅ **СберБизнес** (production-ready): «ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ», multi-sheet (2+ счёта в одном файле), даты как XLSX serial number или строка
- 📋 **Альфа-Бизнес / ВТБ / Тинькофф / 1С** (stubs): структура готова, парсер заполняется когда будет образец выписки
- 🔄 **Generic fallback** (heuristic): пытается распознать любой CSV/XLSX по эвристике колонок (Дата / Сумма / Контрагент / Назначение)
- 🌐 Multi-sheet XLSX
- 🔢 Парсинг сумм с пробелами/запятыми (`«1,234.56»` / `«1 234,56»`)
- 📅 Парсинг дат: DD.MM.YYYY, ISO, XLSX serial numbers
- 🆔 Извлечение ИНН (10/12 цифр) из multi-line cells
- 🛡️ Fail-safe: непонятный файл → пустой результат с флагом `recognizedFormat=null`

## Установка

```bash
npm install @aplo/bank-parsers xlsx
```

`xlsx` — peer dependency, ставится отдельно (он крупный, лучше шарить между пакетами).

## Использование

### Базовый pipeline

```ts
import { parseBankStatement } from '@aplo/bank-parsers'
import { readFile } from 'fs/promises'

const buffer = await readFile('./sber-statement.xlsx')
const result = parseBankStatement(buffer, 'sber-statement.xlsx')

console.log(result.recognizedFormat)  // 'sber-business'
console.log(result.bankName)          // 'ПАО Сбербанк'
console.log(result.accountNumber)     // '****8072'
console.log(result.periodFrom, result.periodTo)
console.log(`Transactions: ${result.rows.length} / ${result.totalRows}`)

for (const tx of result.rows) {
  console.log(`${tx.txDate.toISOString()} ${tx.txType} ${tx.amount} ${tx.counterparty}`)
}
```

### Output shape

```ts
interface ParseResult {
  rows: BankTransactionRow[]      // нормализованные транзакции
  totalRows: number               // всего data rows в файле
  skippedRows: number             // не распарсилось
  bankName: string | null         // из шапки или из распознанного парсера
  accountNumber: string | null    // маскированный (****XXXX) или null
  periodFrom: Date | null
  periodTo: Date | null
  format: 'xlsx' | 'csv'
  recognizedFormat: string | null // 'sber-business' / 'generic' / null
}

interface BankTransactionRow {
  rowIndex: number                // оригинальный номер строки (для трейсинга)
  txDate: Date
  counterparty: string | null
  counterpartyInn: string | null  // 10 или 12 цифр
  description: string | null
  amount: number                  // всегда положительное
  txType: 'CREDIT' | 'DEBIT'      // CREDIT=приход, DEBIT=расход
}
```

### Различать «формат не распознан» vs «выписка пустая»

```ts
if (result.rows.length === 0) {
  if (result.recognizedFormat && result.recognizedFormat !== 'generic') {
    // формат знакомый, но операций нет
    console.log(`Выписка ${result.recognizedFormat}: 0 операций за период`)
  } else {
    // парсер не понял формат
    console.log('Формат файла не распознан')
  }
}
```

### Использовать отдельный парсер напрямую

```ts
import { sberBusinessParser } from '@aplo/bank-parsers/banks/sber-business'

if (sberBusinessParser.detect(rawRows)) {
  const txns = sberBusinessParser.parse(rawRows, meta)
}
```

## Добавление парсера для нового банка

1. Создать `src/banks/<bank>.ts`:

```ts
import type { BankParser, BankTransactionRow, BankMeta } from '../types.js'
import { parseAmount, parseDate, extractInn } from '../helpers.js'

export const yourBankParser: BankParser = {
  id: 'your-bank',
  bankName: 'Ваш Банк',

  detect(rawRows: unknown[][]): boolean {
    // По первым 15-20 строкам — найти уникальный маркер банка
    return rawRows.slice(0, 20).some(r => {
      const s = (r as unknown[]).map(c => String(c ?? '')).join(' ')
      return /Ваш Банк|ВашБанк|UniqueMarker/i.test(s)
    })
  },

  parse(rawRows: unknown[][], meta: BankMeta): BankTransactionRow[] {
    const result: BankTransactionRow[] = []
    // Найти header row, parse data rows, mapping колонок → universal shape
    // ...
    return result
  },
}
```

2. Зарегистрировать в `src/banks/index.ts`:

```ts
import { yourBankParser } from './your-bank.js'

export const BANK_PARSERS: BankParser[] = [
  sberBusinessParser,
  yourBankParser,    // ← добавить ДО genericParser
  ...
  genericParser,     // fallback всегда последний
]
```

3. Написать smoke-тест в `tests/your-bank.test.ts`.

PR welcome.

## Сейчас поддерживается

| Банк | id | Status | Примечания |
|------|-----|--------|------------|
| СберБизнес | `sber-business` | ✅ production | «ВЫПИСКА ОПЕРАЦИЙ ПО ЛИЦЕВОМУ СЧЕТУ», multi-sheet |
| Альфа-Банк | `alfa` | 📋 stub | Жду реальный xlsx |
| ВТБ | `vtb` | 📋 stub | Жду реальный xlsx |
| Тинькофф | `tinkoff` | 📋 stub | Жду реальный xlsx |
| 1С:Бухгалтерия | `one-c` | 📋 stub | Жду реальный xlsx |
| Generic heuristic | `generic` | 🔄 fallback | По эвристике колонок |

## Тесты

```bash
npm test                # все тесты
npm run typecheck       # tsc --noEmit
npm run build           # компиляция в dist/
```

## License

MIT © Aplo (https://aplo.pw)
