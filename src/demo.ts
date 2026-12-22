import type { User } from '@/auth/client'
import type { BillLine } from '@/bill/types'

/** True only in the public demo website, which has no server, AI key or accounts. Set when the site is built. */
export const DEMO = import.meta.env.VITE_DEMO === '1'

export const DEMO_VISITOR: User = { name: 'Demo visitor', username: 'demo', role: 'worker' }

/** The sample photo, told apart from a visitor's own file with the same name by its size in bytes. */
export const SAMPLE_PHOTO = { name: 'dispatch-bill.jpg', size: 152244 }

/** What the sample photo says, saved so the demo can show the next steps without an AI. */
export const SAMPLE_PHOTO_LINES: BillLine[] = [
  { description: 'Ghee 1 L tin x 12', quantity: 6, unit: 'CTN' },
  { description: 'UHT Milk 1 Ltr Tetra Pack x 12', quantity: 10, unit: 'CTN' },
  { description: 'Rice 50 kg jute bag', quantity: 200, unit: 'KGS' },
  { description: 'Edible Oil 15 L Tin', quantity: 4, unit: 'TIN' },
  { description: 'Bisleri Water 1 L x 12', quantity: 8, unit: 'CASE' },
  { description: 'Samsung Microwave MS23K3513AK', quantity: 2, unit: 'NOS' },
  { description: 'Amul Butter 500 g x 20', quantity: 3, unit: 'CTN' },
  { description: 'Cookies 150 g x 32', quantity: 64, unit: 'PCS' },
  { description: 'Plastic Stool 18 inch', quantity: 5, unit: 'NOS' },
]
