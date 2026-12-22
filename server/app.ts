import express, { type NextFunction, type Request, type Response } from 'express'
import { AiError, type AiProvider } from './ai/provider.ts'

export const BILL_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
const MAX_DESCRIPTIONS = 100
const NO_KEY_ESTIMATE = 'No AI key, so new products have no size estimate. Type the sizes in.'
const NO_KEY = 'Photo and PDF bills need an AI key. Add AI_API_KEY to the .env file and restart, or upload the bill as Excel.'

/** Builds the local API around an AI provider, or null when no key is set. */
export function createApp(provider: AiProvider | null) {
  const app = express()

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiKeyConfigured: provider !== null })
  })

  // The file is sent as the raw request body, so nothing is ever written to disk.
  app.post('/api/extract', express.raw({ type: BILL_TYPES, limit: '15mb' }), async (req, res) => {
    if (!provider) throw new AiError(NO_KEY, 503)
    const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    if (!BILL_TYPES.includes(type)) throw new AiError('Use a JPG, PNG, WebP or HEIC photo, or a PDF.', 415)
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new AiError('The file is empty.', 400)
    res.json({ lines: await provider.readBill(req.body, type) })
  })

  app.post('/api/estimate', express.json({ limit: '100kb' }), async (req, res) => {
    if (!provider) throw new AiError(NO_KEY_ESTIMATE, 503)
    const descriptions: unknown = req.body?.descriptions
    const valid = Array.isArray(descriptions) && descriptions.length > 0 && descriptions.length <= MAX_DESCRIPTIONS && descriptions.every((d) => typeof d === 'string')
    if (!valid) throw new AiError(`Send 1 to ${MAX_DESCRIPTIONS} product names.`, 400)
    res.json({ estimates: await provider.estimateBoxes(descriptions) })
  })

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err)
    if (err instanceof AiError) return void res.status(err.status).json({ error: err.message })
    if ((err as { type?: string })?.type === 'entity.too.large') return void res.status(413).json({ error: 'The file is over 15 MB. Take a smaller photo.' })
    console.error(err)
    res.status(502).json({ error: 'Something went wrong while reading the bill.' })
  })
  return app
}
