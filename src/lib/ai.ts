import { AIError, AIErrorCode, AgentPlatformBackend, GoogleAIBackend, getAI, getGenerativeModel } from 'firebase/ai'
import type { ModelParams, Part, Schema } from 'firebase/ai'
import { app, firebaseEnabled } from './firebase'
import { t } from './i18n'

// Gemini, called through the Firebase project (AI Logic must be turned on there).
// App Check, when a site key is set, adds proof that a request comes from this app.
export const aiEnabled = firebaseEnabled

// Two routes to the same Gemini models. 'google' is the Gemini Developer API (AI Studio):
// a free daily allowance, or prepaid credit. 'vertex' is Vertex AI, billed to the Google
// Cloud account, which can use Google Cloud trial credit. It needs the Blaze plan. (The SDK now
// calls Vertex AI the Agent Platform.)
const VERTEX = import.meta.env.VITE_AI_PROVIDER === 'vertex'
const backend = () => (VERTEX ? new AgentPlatformBackend(import.meta.env.VITE_AI_LOCATION || 'global') : new GoogleAIBackend())

// Best model first. When one is busy, limited or too slow, the next one takes over.
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite']

// One try may take this long, and all tries together this long. A sommelier answer
// has taken about 25 seconds on a good connection.
const TRY_MS = 60_000
const TOTAL_MS = 100_000
// Not worth starting another try with less time than this left.
const LEAST_MS = 10_000
const RETRY_WAITS_MS = [1_500, 4_000]

// Models whose allowance for the day is used up, and when to try them again. The
// app does not know when the allowance resets, so it looks again every hour. Web search
// and opening links have their own allowance: without any left, labels can still be read.
const restingUntil = new Map<string, number>()
const HOUR_MS = 60 * 60 * 1000

export type AiProblem = 'offline' | 'slow' | 'busy' | 'day' | 'unreadable' | 'refused' | 'nolabel' | 'nolist' | 'photo'

export const PROBLEMS: Record<AiProblem, string> = {
  offline: 'The AI could not be reached. Check your signal, then try again.',
  slow: 'The AI took too long to answer. The signal may be weak here. Try again in a moment.',
  busy: 'The AI is busy right now. Try again in a minute.',
  day: "Today's AI allowance is used up. Try again later today or tomorrow.",
  unreadable: 'The AI sent an answer that could not be read. Try again.',
  refused: 'The AI is not available right now. Trying again may not help.',
  nolabel: 'No label could be read. Try closer, with more light.',
  nolist: 'No wine list could be read at that link. Try pasting the list instead.',
  photo: 'That file could not be opened as an image.',
}

// Something that went wrong with the AI, in words for the person using the app.
export class AiError extends Error {
  readonly problem: AiProblem
  constructor(problem: AiProblem) {
    super(t(PROBLEMS[problem]))
    this.problem = problem
  }
}

// What to show for any failure. Technical details go to the console, not the screen.
export function aiMessage(e: unknown): string {
  if (e instanceof AiError) return e.message
  console.error(e)
  return t('Something went wrong. Try again.')
}

// Works out what kind of failure this is from what the SDK throws.
export function problemOf(e: unknown): AiProblem {
  if (e instanceof AiError) return e.problem
  if (e instanceof SyntaxError) return 'unreadable'
  // The connection dropped while the answer was still arriving.
  if (e instanceof TypeError) return 'offline'
  if (!(e instanceof AIError)) return 'refused'
  const status = e.customErrorData?.status ?? 0
  // Vertex AI also answers 429 when many people use it at once, which passes in seconds.
  // Only a limit that names the day lasts.
  if (status === 429) return /per ?day|daily/i.test(e.message) ? 'day' : 'busy'
  if (status >= 500 || status === 408) return 'busy'
  if (status >= 400) return 'refused'
  // The answer arrived but was blocked, cut short or empty.
  if (e.code === AIErrorCode.RESPONSE_ERROR || e.code === AIErrorCode.PARSE_FAILED) return 'unreadable'
  return /Error fetching from/.test(e.message) ? 'offline' : 'refused'
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

type Settings = Omit<ModelParams, 'model'>

// One request to one model, dropped after a time limit so that a stuck upload
// does not keep using a weak connection.
async function tryOnce<T>(name: string, settings: Settings, parts: (string | Part)[], read: (text: string) => T, ms: number): Promise<T> {
  const stop = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const model = getGenerativeModel(getAI(app!, { backend: backend() }), { ...settings, model: name })
    return await Promise.race([
      model.generateContent(parts, { signal: stop.signal }).then(({ response }) => read(response.text())),
      // A race, because the App Check step can wait forever and does not listen to the signal.
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AiError('slow'))
          stop.abort()
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

// Sends the request, and tries again in the ways that can help: the same model after a
// dropped connection, the next model when one is busy, slow or answers nonsense.
// `read` turns the text into the answer, and throws when it is not usable.
async function ask<T>(settings: Settings, prompt: string, photos: string[], read: (text: string) => T): Promise<T> {
  const parts = [
    prompt,
    ...photos.map((dataUrl) => {
      const [meta, data] = dataUrl.split(',')
      return { inlineData: { mimeType: meta.slice(5, meta.indexOf(';')), data } } as Part
    }),
  ]
  const deadline = Date.now() + TOTAL_MS
  const allowance = (model: string) => (settings.tools ? `${model} with tools` : model)
  const awake = () => MODELS.filter((m) => (restingUntil.get(allowance(m)) ?? 0) <= Date.now())
  let queue = awake()
  let problem: AiProblem = 'day'
  let drops = 0
  let nonsense = 0
  let secondRound = false

  while (queue.length > 0) {
    const left = deadline - Date.now()
    if (left < LEAST_MS) break
    const name = queue[0]
    try {
      return await tryOnce(name, settings, parts, read, Math.min(TRY_MS, left))
    } catch (e) {
      const now = problemOf(e)
      console.warn(`AI request to ${name}: ${now}`, e)
      // One model with no allowance left says little when another was only busy.
      if (now !== 'day') problem = now
      if (now === 'offline') {
        if (navigator.onLine === false || drops >= RETRY_WAITS_MS.length) break
        await pause(RETRY_WAITS_MS[drops++])
        continue
      }
      if (now === 'nolist' || (now === 'unreadable' && ++nonsense > 1)) break
      // Another model gets the same refusal, unless only this one is gone (404).
      if (now === 'refused' && !(e instanceof AIError && e.customErrorData?.status === 404)) break
      if (now === 'day') restingUntil.set(allowance(name), Date.now() + HOUR_MS)
      queue = queue.slice(1)
      // The last model was busy too: wait a little and go round once more.
      if (queue.length === 0 && now === 'busy' && !secondRound) {
        secondRound = true
        await pause(RETRY_WAITS_MS[1])
        queue = awake()
      }
    }
  }
  throw new AiError(problem)
}

// Asks for an answer in the shape of the schema. Photos are JPEG or PNG data URLs.
// `usable` checks that the parts the screens cannot do without are there.
export function generateJson<T>(
  system: string,
  schema: Schema,
  prompt: string,
  photos: string[],
  usable: (answer: T) => boolean,
): Promise<T> {
  return ask(
    { systemInstruction: system, generationConfig: { responseMimeType: 'application/json', responseSchema: schema } },
    prompt,
    photos,
    (text) => {
      const answer = JSON.parse(text) as T
      if (!answer || !usable(answer)) throw new AiError('unreadable')
      return answer
    },
  )
}

// Opens a web page, such as the menu behind a restaurant's QR code, and copies
// out its wine list as plain text. A separate step, because a model reading a
// link cannot also be held to an answer shape.
export function readWineListAt(url: string): Promise<string> {
  return ask(
    { tools: [{ urlContext: {} }] },
    `Open ${url}. It is a restaurant menu. Copy out every wine on it, one per line, with producer, wine name, vintage, colour, and the price of a bottle and of a glass when shown. Copy exactly what is written; never add a wine that is not there. If the page cannot be opened or has no wine list, answer only: NO WINE LIST.`,
    [],
    (text) => {
      if (/NO WINE LIST/.test(text) || text.trim().length < 20) throw new AiError('nolist')
      return text.trim()
    },
  )
}

// Sizes to try for a photo, best first: the longest side in pixels and the JPEG quality.
const PHOTO_STEPS = [
  [1600, 0.85],
  [1600, 0.7],
  [1600, 0.55],
  [1280, 0.6],
  [1024, 0.6],
] as const
// In characters of the data URL. About 400 KB: some 18 seconds at 250 kbit/s.
export const PHOTO_LIMIT = 550_000

// The first step that fits the limit, or the smallest one.
export function fitPhoto(encode: (side: number, quality: number) => string, limit = PHOTO_LIMIT): string {
  let out = ''
  for (const [side, quality] of PHOTO_STEPS) {
    out = encode(side, quality)
    if (out.length <= limit) break
  }
  // A phone short of memory gives back an empty picture.
  if (!out.startsWith('data:image/')) throw new AiError('photo')
  return out
}

// Shrinks a phone photo before sending it, as a JPEG data URL.
export function resizeToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      try {
        resolve(
          fitPhoto((side, quality) => {
            const scale = Math.min(1, side / Math.max(img.width, img.height))
            const width = Math.round(img.width * scale)
            const height = Math.round(img.height * scale)
            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width
              canvas.height = height
              canvas.getContext('2d')?.drawImage(img, 0, 0, width, height)
            }
            return canvas.toDataURL('image/jpeg', quality)
          }),
        )
      } catch {
        reject(new AiError('photo'))
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new AiError('photo'))
    }
    img.src = url
  })
}

// A small square photo for wine cards, cropped from the centre. About 10 KB.
export function thumbnail(dataUrl: string, size = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      canvas
        .getContext('2d')
        ?.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
      resolve(canvas.toDataURL('image/jpeg', 0.72))
    }
    img.onerror = () => reject(new Error('Unreadable image'))
    img.src = dataUrl
  })
}

export interface MarketPrice {
  value: number
  source: string
  url: string
  checkedAt: string
}

// Looks up what a wine costs today, on Garrafeira Nacional first and Vivino second,
// with Google Search. One AI request. Returns null when no price is found.
export async function lookUpPrice(wine: string, vintage?: number | null): Promise<MarketPrice | null> {
  const name = [wine, vintage].filter(Boolean).join(' ')
  const text = await ask(
    { tools: [{ googleSearch: {} }] },
    `Find the price of the Portuguese wine "${name}" for a 75 cl bottle. Search garrafeiranacional.com first, then vivino.com. If that exact vintage is not listed, use the closest vintage. Use the regular price, not a promotion. Keep any notes short, and end your answer with exactly one final line in this form:
PRICE: 12.99 | SOURCE: Garrafeira Nacional | URL: https://...
Only if neither site lists this wine at all, end with: NO PRICE`,
    [],
    (answer) => {
      if (!answer.trim()) throw new AiError('unreadable')
      return answer
    },
  )
  const m = text.match(/PRICE:\s*([\d.,]+)\s*\|\s*SOURCE:\s*([^|\n]+?)\s*\|\s*URL:\s*(\S+)/i)
  if (!m) return null
  const value = Number(m[1].replace(',', '.'))
  if (!Number.isFinite(value) || value <= 0) return null
  return { value, source: m[2].trim(), url: m[3].trim(), checkedAt: new Date().toISOString() }
}
