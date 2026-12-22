import type { BillLine, BoxEstimate } from '../../src/bill/types.ts'

/** Everything the app asks of an AI model. To use another company's model, write one of these. */
export interface AiProvider {
  name: string
  readBill(file: Buffer, mimeType: string): Promise<BillLine[]>
  /** Estimates keyed by description. Products the model could not size are left out. */
  estimateBoxes(descriptions: string[]): Promise<Record<string, BoxEstimate>>
}

/** An error whose message is safe and useful to show the loader. */
export class AiError extends Error {
  readonly status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}
