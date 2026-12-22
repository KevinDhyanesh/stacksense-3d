/** One goods line read from a bill, before it is matched to the catalog. */
export interface BillLine {
  /** Product wording exactly as billed. */
  description: string
  quantity: number
  /** Unit as billed, e.g. "CTN", "PCS", "KG". Absent when the bill does not say. */
  unit?: string
  /** Item code or SKU, when the bill has one. */
  code?: string
  /** Set when the bill has a pieces column next to the cases column. */
  alsoPieces?: number
  /** Why the quantity cannot be trusted as read, e.g. "10+2". The loader must check the count. */
  doubt?: string
}

/** Carton size and weight guessed by the AI for a product the catalog does not know (mm, kg). */
export interface BoxEstimate {
  length: number
  width: number
  height: number
  weight: number
  fragile: boolean
}
