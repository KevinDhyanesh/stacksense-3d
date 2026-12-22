import { ApiError, GoogleGenAI, type Part } from '@google/genai'
import { ESTIMATES_SCHEMA, estimatePrompt, LINES_SCHEMA, parseEstimates, parseLines, READ_BILL_PROMPT } from './parse.ts'
import { AiError, type AiProvider } from './provider.ts'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

/** Turns Google's errors into something a loader can act on. */
function explain(e: unknown, model: string): AiError {
  if (e instanceof AiError) return e
  console.error('[gemini]', e instanceof Error ? e.message : e)
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403 || /api key/i.test(e.message)) return new AiError('Google did not accept the AI key. Check AI_API_KEY in .env, then restart the app.', 502)
    if (e.status === 404) return new AiError(`The AI model "${model}" is not available. Set another AI_MODEL in .env.`, 502)
    if (e.status === 429) return new AiError('The free AI limit is used up for now. Wait a minute, or upload the bill as Excel.', 429)
    if (e.status >= 500) return new AiError('The AI service is busy. Try again in a minute.', 503)
    return new AiError('The AI service could not process this request.', 502)
  }
  return new AiError('Could not reach the AI service. Check your internet connection, or upload the bill as Excel.', 503)
}

export function createGemini(apiKey: string, model = DEFAULT_GEMINI_MODEL): AiProvider {
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 60_000 } })
  const ask = async (parts: Part[], schema: unknown): Promise<string> => {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: { responseMimeType: 'application/json', responseJsonSchema: schema },
      })
      return response.text ?? ''
    } catch (e) {
      throw explain(e, model)
    }
  }
  return {
    name: `Gemini (${model})`,
    readBill: async (file, mimeType) =>
      parseLines(await ask([{ inlineData: { data: file.toString('base64'), mimeType } }, { text: READ_BILL_PROMPT }], LINES_SCHEMA)),
    estimateBoxes: async (descriptions) => parseEstimates(await ask([{ text: estimatePrompt(descriptions) }], ESTIMATES_SCHEMA), descriptions),
  }
}
