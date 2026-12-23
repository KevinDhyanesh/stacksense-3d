/**
 * Local API server for StackSense 3D.
 *
 * Runs next to the Vite dev server (see `npm run dev`). Vite proxies /api/* here,
 * so the AI key in .env never reaches the browser. It listens on this machine only,
 * so nobody else on the network can spend the key.
 */
import 'dotenv/config'
import { homedir } from 'node:os'
import path from 'node:path'
import { createGemini } from './ai/gemini.ts'
import { createApp } from './app.ts'
import { createAuth } from './auth.ts'

const port = Number(process.env.API_PORT ?? 8787)
const key = process.env.AI_API_KEY?.trim()
const provider = key ? createGemini(key, process.env.AI_MODEL?.trim() || undefined) : null

// Outside the project folder: Vite serves files from there to the browser, and this one must never be served.
const auth = process.argv.includes('--no-sign-in') ? null : createAuth(path.join(process.env.STACKSENSE_DATA ?? path.join(homedir(), '.stacksense-3d'), 'users.json'))

createApp(provider, auth).listen(port, '127.0.0.1', (error?: Error) => {
  if (error) {
    console.error(`StackSense API could not start on port ${port}. Is it already running in another window? (${error.message})`)
    process.exit(1)
  }
  console.log(`StackSense API listening on http://localhost:${port}. AI: ${provider?.name ?? 'no key, Excel bills only'}. Sign-in: ${auth ? 'on' : 'off'}`)
})
