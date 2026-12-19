import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PT } from './i18n'

// The real Firebase AI SDK, with only the network replaced.
vi.mock('./firebase', async () => {
  const { initializeApp } = await import('firebase/app')
  return { app: initializeApp({ apiKey: 'k', projectId: 'p', appId: '1:1:web:1' }), firebaseEnabled: true }
})

type Reply = () => Promise<Response>
let replies: Reply[] = []
let models: string[] = []

const json = (status: number, body: unknown): Reply => () => Promise.resolve(new Response(JSON.stringify(body), { status }))
const answer = (text: string) => json(200, { candidates: [{ index: 0, finishReason: 'STOP', content: { role: 'model', parts: [{ text }] } }] })
const failure = (status: number, message: string) => json(status, { error: { message } })
const dropped: Reply = () => Promise.reject(new TypeError('Failed to fetch'))
const label = { name: 'Altano Reserva', producer: 'Symington', vintage: 2019, type: 'Red', region: 'Douro', tier: 'Reserva' }

// Each test gets a fresh copy, because the module remembers which models are used up for the day.
const load = async () => ({ ...(await import('./ai')), ...(await import('./scan')) })
const photo = 'data:image/jpeg;base64,AAAA'

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  models = []
  // The last reply repeats.
  vi.stubGlobal('fetch', (url: string | URL, init: RequestInit) => {
    models.push(/models\/([^:]+)/.exec(String(url))![1])
    const reply = replies.length > 1 ? replies.shift()! : replies[0]
    return Promise.race([
      reply(),
      new Promise<never>((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))),
    ])
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Runs a label reading to its end and gives the wine's name or the problem, with the waiting time.
async function readLabel(ai: Awaited<ReturnType<typeof load>>, ...next: Reply[]) {
  replies = next
  models = []
  const start = Date.now()
  let took = 0
  const done = ai
    .scanLabel([photo])
    .then((b) => b.name, (e) => ai.problemOf(e))
    .finally(() => (took = Date.now() - start))
  await vi.runAllTimersAsync()
  return { result: await done, seconds: took / 1000, requests: models.length }
}

describe('when an AI request fails', () => {
  it('tries again after the connection drops, then answers', async () => {
    expect(await readLabel(await load(), dropped, answer(JSON.stringify(label)))).toMatchObject({ result: 'Altano Reserva', requests: 2 })
  })

  it('gives up on a dead connection within seconds', async () => {
    const { result, seconds, requests } = await readLabel(await load(), dropped)
    expect({ result, requests }).toEqual({ result: 'offline', requests: 3 })
    expect(seconds).toBeLessThan(10)
  })

  it('does not wait at all when the phone knows it has no connection', async () => {
    vi.stubGlobal('navigator', { onLine: false, language: 'en' })
    expect(await readLabel(await load(), dropped)).toMatchObject({ result: 'offline', requests: 1, seconds: 0 })
  })

  it('stops waiting for an answer that never comes', async () => {
    const { result, seconds } = await readLabel(await load(), () => new Promise(() => undefined))
    expect(result).toBe('slow')
    expect(seconds).toBeLessThanOrEqual(100)
  })

  it('works again right after a short rate limit', async () => {
    const ai = await load()
    const limit = failure(429, 'Resource exhausted. Please try again later.')
    expect(await readLabel(ai, limit)).toMatchObject({ result: 'busy', requests: 6 })
    expect(await readLabel(ai, answer(JSON.stringify(label)))).toMatchObject({ result: 'Altano Reserva', requests: 1 })
  })

  it('rests a model whose day is used up, and tries it again an hour later', async () => {
    const ai = await load()
    const spent = failure(429, 'Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier')
    expect(await readLabel(ai, spent)).toMatchObject({ result: 'day', requests: 3 })
    expect(await readLabel(ai, answer(JSON.stringify(label)))).toMatchObject({ result: 'day', requests: 0 })
    vi.advanceTimersByTime(61 * 60 * 1000)
    expect(await readLabel(ai, answer(JSON.stringify(label)))).toMatchObject({ result: 'Altano Reserva' })
  })

  it('still reads labels when only the web search allowance is used up', async () => {
    const ai = await load()
    replies = [failure(429, 'Quota exceeded: GroundedRequestsPerDay')]
    const price = ai.lookUpPrice('Altano').catch((e) => ai.problemOf(e))
    await vi.runAllTimersAsync()
    expect(await price).toBe('day')
    expect(await readLabel(ai, answer(JSON.stringify(label)))).toMatchObject({ result: 'Altano Reserva' })
  })

  it('moves to the next model when one is overloaded', async () => {
    await readLabel(await load(), failure(503, 'The model is overloaded.'), answer(JSON.stringify(label)))
    expect(models).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash'])
  })

  it('asks once more after an unreadable answer, and only once', async () => {
    const ai = await load()
    for (const bad of [answer('Here is the wine: {"na'), answer('{}'), json(200, { candidates: [{ index: 0, finishReason: 'MAX_TOKENS' }] })]) {
      expect(await readLabel(ai, bad)).toMatchObject({ result: 'unreadable', requests: 2 })
    }
  })

  it('says the AI is not available when billing or access is refused', async () => {
    expect(await readLabel(await load(), failure(403, 'This API method requires billing to be enabled.'))).toMatchObject({ result: 'refused', requests: 1 })
  })

  it('skips a model that Google has retired', async () => {
    expect(await readLabel(await load(), failure(404, 'Publisher Model was not found.'), answer(JSON.stringify(label)))).toMatchObject({
      result: 'Altano Reserva',
      requests: 2,
    })
  })

  it('says when no label could be read instead of filling in nothing', async () => {
    expect(await readLabel(await load(), answer(JSON.stringify({ ...label, name: '', producer: '' })))).toMatchObject({ result: 'nolabel' })
  })

  it('has every message in Portuguese, and never shows technical text', async () => {
    const { PROBLEMS, aiMessage } = await load()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    for (const english of [...Object.values(PROBLEMS), 'Something went wrong. Try again.']) expect(PT[english], english).toBeTruthy()
    expect(aiMessage(new Error('AI: Error fetching from https://…'))).toBe('Something went wrong. Try again.')
  })
})

describe('what was read and what was typed', () => {
  it('keeps what the person typed, and is not emptied by what could not be read', async () => {
    const { mergeRead } = await load()
    const form = { name: 'My name', grapes: 'Baga', vintage: 2018 as number | null, notes: '' }
    const read = { name: 'Other', grapes: '', vintage: null, notes: 'Fresh' }
    expect(mergeRead(form, read, new Set(['name']))).toEqual({ name: 'My name', grapes: 'Baga', vintage: 2018, notes: 'Fresh' })
  })
})

describe('photo size', () => {
  const ofLength = (n: number) => 'data:image/jpeg;base64,'.padEnd(n, 'A')

  it('keeps the best quality that fits, and makes a heavy photo smaller', async () => {
    const { fitPhoto } = await load()
    const tried: number[][] = []
    const encode = (size: number) => (side: number, quality: number) => {
      tried.push([side, quality])
      return ofLength(Math.round(size * (side / 1600) ** 2 * quality))
    }
    expect(fitPhoto(encode(400_000)).length).toBe(340_000)
    expect(tried).toEqual([[1600, 0.85]])
    expect(fitPhoto(encode(1_400_000)).length).toBeLessThanOrEqual(550_000)
  })

  it('refuses the empty picture a phone gives when it is short of memory', async () => {
    const { fitPhoto } = await load()
    expect(() => fitPhoto(() => 'data:,')).toThrow('could not be opened')
  })
})
