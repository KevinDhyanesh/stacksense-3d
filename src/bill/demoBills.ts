import bills from './demo-bills.json'
import type { BillLine } from './types'

/** A made-up bill picture anyone can try. `lines` is what the picture says. */
export interface DemoBill { id: string; title: string; about: string; lines: BillLine[]; sha256: string }

export const DEMO_BILLS: DemoBill[] = bills
export const demoBillUrl = (id: string) => `/samples/bills/${id}.jpg`

/** Finds the demo bill this file is a copy of, whatever the file is called now. */
export async function findDemoBill(file: Blob): Promise<DemoBill | undefined> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))
  const sha256 = Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
  return DEMO_BILLS.find((b) => b.sha256 === sha256)
}
