import { ApiError, GoogleGenAI, ThinkingLevel, type Part } from '@google/genai'
import { ESTIMATES_SCHEMA, estimatePrompt, LINES_SCHEMA, parseEstimates, parseLines, READ_BILL_PROMPT } from './parse.ts'
import { AiError, type AiProvider } from './provider.ts'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'
/** Tried in turn when the default is overloaded or out of free quota. Each model has its own capacity. */
const BACKUP_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite']

const isTimeout = (e: unknown) => e instanceof Error && /abort|timeout|timed out/i.test(`${e.name} ${e.message}`)

/** Turns Google's errors into something a loader can act on. */
function explain(e: unknown, model: string): AiError {
  if (e instanceof AiError) return e
  console.error(`[gemini] ${model}:`, e instanceof Error ? e.message : e)
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403 || /api key/i.test(e.message)) return new AiError('Google did not accept the AI key. Check AI_API_KEY in .env, then restart the app.', 502)
    if (e.status === 404) return new AiError(`The AI model "${model}" is not available. Set another AI_MODEL in .env.`, 502)
    if (e.status === 429) return new AiError('The free AI limit is used up for now. Wait a minute, or upload the bill as Excel.', 429)
    if (e.status >= 500) return new AiError('The AI service is busy. Try again in a minute.', 503)
    return new AiError('The AI service could not process this request.', 502)
  }
  if (isTimeout(e)) return new AiError('The AI service is busy. Try again in a minute.', 503)
  return new AiError('Could not reach the AI service. Check your internet connection, or upload the bill as Excel.', 503)
}

/** Asks the models in order until one answers. Only trouble with that model itself moves on to the next. */
export async function askFirstFree(models: string[], ask: (model: string) => Promise<string>, onTrouble?: (model: string) => void): Promise<string> {
  let last = new AiError('No AI model is set.')
  for (const model of models) {
    try {
      return await ask(model)
    } catch (e) {
      last = explain(e, model)
      const tryNext = isTimeout(e) || (e instanceof ApiError && (e.status === 404 || e.status === 429 || e.status >= 500))
      if (!tryNext) break
      onTrouble?.(model)
    }
  }
  throw last
}

const REST_MS = 10 * 60_000

/** Remembers which models just failed, so the next request does not wait for them again. */
export function createRota(models: string[], now: () => number = Date.now) {
  const restingUntil = new Map<string, number>()
  const resting = (m: string) => (restingUntil.get(m) ?? 0) > now()
  return {
    order: () => [...models.filter((m) => !resting(m)), ...models.filter(resting)],
    rest: (model: string) => void restingUntil.set(model, now() + REST_MS),
  }
}

export function createGemini(apiKey: string, chosen?: string): AiProvider {
  // The SDK would retry a busy model five times (about a minute). Another model is usually free sooner.
  const ai = new GoogleGenAI({ apiKey })
  const models = chosen ? [chosen] : [DEFAULT_GEMINI_MODEL, ...BACKUP_MODELS]
  const rota = createRota(models)
  const ask = (parts: Part[], schema: unknown) =>
    askFirstFree(rota.order(), async (model) => {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          httpOptions: { timeout: models.length > 1 ? 20_000 : 60_000, retryOptions: { attempts: 1 } },
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          // Copying a table needs little reasoning, and low is much faster.
          ...(model === DEFAULT_GEMINI_MODEL && { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
        },
      })
      return response.text ?? ''
    }, rota.rest)
  return {
    name: `Gemini (${models[0]})`,
    readBill: async (file, mimeType) =>
      parseLines(await ask([{ inlineData: { data: file.toString('base64'), mimeType } }, { text: READ_BILL_PROMPT }], LINES_SCHEMA)),
    estimateBoxes: async (descriptions) => parseEstimates(await ask([{ text: estimatePrompt(descriptions) }], ESTIMATES_SCHEMA), descriptions),
  }
}
