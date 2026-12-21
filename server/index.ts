/**
 * Local API server for StackSense 3D.
 *
 * Runs next to the Vite dev server (see `npm run dev`). Vite proxies /api/* here,
 * so the AI key in .env never reaches the browser. Batch 4 adds the bill-extraction
 * call; for now /api/extract answers 501.
 */
import 'dotenv/config'
import express from 'express'

const app = express()
app.use(express.json({ limit: '15mb' }))

const port = Number(process.env.API_PORT ?? 8787)

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiKeyConfigured: Boolean(process.env.AI_API_KEY) })
})

app.post('/api/extract', (_req, res) => {
  if (!process.env.AI_API_KEY) {
    res.status(503).json({ error: 'AI_API_KEY is not set. Copy .env.example to .env and add your key.' })
    return
  }
  res.status(501).json({ error: 'Bill extraction arrives in Batch 4.' })
})

app.listen(port, () => {
  console.log(`StackSense API listening on http://localhost:${port}`)
})
