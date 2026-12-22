import { DEMO, SAMPLE_PHOTO, SAMPLE_PHOTO_LINES } from '@/demo'
import { parseCsv, rowsToBillLines } from './rows'
import type { BillLine, BoxEstimate } from './types'

export const BILL_ACCEPT = '.xlsx,.csv,.pdf,image/*'
const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
}

const NO_TABLE = 'No goods table found. The sheet needs a heading row with a product column and a quantity column.'

async function callApi<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, { method: 'POST', ...init })
  } catch {
    throw new Error('The local API is not running. Start the app with "npm run dev".')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) throw new Error(body?.error ?? 'The local API is not running. Start the app with "npm run dev".')
  return body as T
}

/** Reads a bill of any supported kind. Excel and CSV stay in the browser; photos and PDFs go to the AI. */
export async function readBill(file: File): Promise<{ lines: BillLine[]; warning?: string }> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (extension === 'xls') throw new Error('This is an old .xls file. In Excel, use Save As and choose .xlsx.')

  if (extension === 'xlsx') {
    // Loaded only when needed, so the app itself starts faster.
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    const sheets = await readXlsxFile(file).catch(() => {
      throw new Error('This Excel file could not be opened. It may be damaged or locked with a password.')
    })
    const found = sheets.map(({ sheet, data }) => ({ sheet, lines: rowsToBillLines(data) })).filter((s) => s.lines.length > 0)
    if (found.length === 0) throw new Error(NO_TABLE)
    // Extra sheets are often copies of the same bill, so adding them up could double the load.
    const skipped = found.slice(1).map((s) => `"${s.sheet}"`).join(', ')
    return { lines: found[0].lines, ...(skipped && { warning: `Only the sheet "${found[0].sheet}" was read. Not read: ${skipped}.` }) }
  }
  if (extension === 'csv') {
    const lines = rowsToBillLines(parseCsv(await file.text()))
    if (lines.length === 0) throw new Error(NO_TABLE)
    return { lines }
  }

  const type = TYPE_BY_EXTENSION[extension] ?? file.type
  if (!Object.values(TYPE_BY_EXTENSION).includes(type)) throw new Error('Use an Excel (.xlsx), CSV or PDF file, or a photo.')
  if (DEMO) {
    if (file.name === SAMPLE_PHOTO.name && file.size === SAMPLE_PHOTO.size) {
      return { lines: SAMPLE_PHOTO_LINES, warning: 'This is a saved reading of the sample photo. The demo website does not run the AI.' }
    }
    throw new Error('The demo cannot read photos or PDFs, because the AI runs only in the full app. Use an Excel or CSV bill, or try the sample photo.')
  }
  const { lines } = await callApi<{ lines: BillLine[] }>('/api/extract', { headers: { 'Content-Type': type }, body: file })
  if (lines.length === 0) throw new Error('No goods lines were found on this bill. Try a sharper, straight-on photo.')
  return { lines }
}

/** Asks the AI for carton sizes of products the catalog does not know. */
export async function estimateBoxes(descriptions: string[]): Promise<Record<string, BoxEstimate>> {
  if (DEMO) throw new Error('The demo does not guess sizes. Type the size and weight of each new product.')
  const all: Record<string, BoxEstimate> = {}
  for (let i = 0; i < descriptions.length; i += 100) {
    const { estimates } = await callApi<{ estimates: Record<string, BoxEstimate> }>('/api/estimate', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ descriptions: descriptions.slice(i, i + 100) }),
    })
    Object.assign(all, estimates)
  }
  return all
}
