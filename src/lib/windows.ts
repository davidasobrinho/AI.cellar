import type { AgeVerdict, Bottle, Cellar, DrinkWindow, Region, Storage, Tier, WineType } from '../types'
import { lang, t, years } from './i18n'

// When to drink a bottle. A window set for the wine itself (read from the label
// or typed in) wins. Otherwise it is a rule-of-thumb estimate by style, region
// and level. Then, except for a window set by hand, it moves with what was found
// when a bottle was opened (too young, past its best) and closes earlier for warm
// storage. Nothing is saved back: the window is worked out each time it is shown.

export type WindowStatus = 'Drink soon' | 'At peak' | 'Ready' | 'Wait' | 'Hold' | 'Past best' | 'Ready any time' | 'Unknown'

// Most time-sensitive first. Used to sort lists and order the filters.
export const STATUS_ORDER: WindowStatus[] = [
  'Drink soon',
  'At peak',
  'Ready',
  'Ready any time',
  'Wait',
  'Hold',
  'Past best',
  'Unknown',
]

export const STATUS_DESCRIPTION: Record<WindowStatus, string> = {
  'Drink soon': 'Past its peak and starting to fade. Open in the next year or so.',
  'At peak': 'Drinking at its best right now. A great moment to open it.',
  Ready: 'Drinkable now, but will still improve with a few more years.',
  Wait: 'Still too young. Leave it in the cellar for now.',
  Hold: 'Kept on purpose: a gift, an occasion or an investment. The sommelier will not suggest it.',
  'Past best': 'Likely beyond its window. Open one soon to check.',
  'Ready any time': 'Aged before bottling. It does not improve in the bottle.',
  Unknown: 'Add a vintage to get an estimate.',
}

export interface DrinkingWindow {
  status: WindowStatus
  // Null when the wine has no meaningful window.
  dates: DrinkWindow | null
  source: 'This wine' | 'Its style' | null
  hint: string
  // Why the window is what it is, in a sentence or two.
  why: string
}

// Years after the vintage: drink from, peak from, peak to, drink until.
type Offsets = [number, number, number, number]

const STILL: Record<'Red' | 'White', Record<Tier, Offsets>> = {
  Red: {
    Everyday: [1, 2, 5, 8],
    Reserva: [3, 5, 10, 15],
    'Grande Reserva or top': [5, 8, 18, 25],
  },
  White: {
    Everyday: [0, 1, 2, 4],
    Reserva: [1, 2, 6, 9],
    'Grande Reserva or top': [2, 3, 10, 15],
  },
}

const FIXED: Partial<Record<WineType, Offsets>> = {
  Rosé: [0, 0, 2, 3],
  Sparkling: [0, 1, 5, 8],
  'Vintage Port': [10, 20, 50, 70],
  'LBV Port': [4, 5, 15, 20],
}

// Wines aged in cask before bottling. They do not improve in the bottle.
const STABLE: WineType[] = ['Tawny or other Port', 'Madeira', 'Moscatel']

// Regions whose serious reds are built on tannin and acidity and keep longer.
const LONG_LIVED_RED_REGIONS: Region[] = ['Douro', 'Dão', 'Bairrada']

// In Portugal "Reserva" is a legal label, not a promise of ageing, and many estates sell
// their serious red with no label at all. So for a red, the price corrects the level: a
// Reserva under CHEAP_RESERVA euros gets the everyday window, and an everyday red from
// SERIOUS_RED euros gets the Reserva one. Checked against critics in windows.critics.test.ts.
export const CHEAP_RESERVA = 10
export const SERIOUS_RED = 15

const priceOf = (b: Partial<Pick<Bottle, 'priceToday' | 'pricePaid'>>) => b.priceToday ?? b.pricePaid ?? null

function levelOf(type: WineType, tier: Tier, price: number | null): Tier {
  if (type !== 'Red' || price === null || price <= 0) return tier
  if (tier === 'Reserva' && price < CHEAP_RESERVA) return 'Everyday'
  if (tier === 'Everyday' && price >= SERIOUS_RED) return 'Reserva'
  return tier
}

function offsetsFor(type: WineType, region: Region, given: Tier, price: number | null = null): Offsets | null {
  const tier = levelOf(type, given, price)
  if (type === 'Red' || type === 'White') {
    const base = STILL[type][tier]
    if (type === 'Red' && tier !== 'Everyday' && LONG_LIVED_RED_REGIONS.includes(region)) {
      return [base[0], base[1], Math.round(base[2] * 1.25), Math.round(base[3] * 1.25)]
    }
    return base
  }
  return FIXED[type] ?? null
}

type Windowed = Pick<Bottle, 'type' | 'region' | 'tier' | 'vintage' | 'window' | 'hold'> &
  Partial<Pick<Bottle, 'id' | 'cellarId' | 'producer' | 'openings' | 'windowSource' | 'priceToday' | 'pricePaid'>>

// The style estimate alone, for showing next to a window set by hand or for prefilling one.
export function styleWindow(bottle: Windowed): DrinkWindow | null {
  const offsets = offsetsFor(bottle.type, bottle.region, bottle.tier, priceOf(bottle))
  if (bottle.vintage === null || offsets === null) return null
  const [drinkFrom, peakFrom, peakTo, drinkUntil] = offsets.map((o) => bottle.vintage! + o)
  return { drinkFrom, peakFrom, peakTo, drinkUntil }
}

function statusOf(w: DrinkWindow, year: number): WindowStatus {
  if (year < w.drinkFrom) return 'Wait'
  if (year < w.peakFrom) return 'Ready'
  if (year <= w.peakTo) return 'At peak'
  if (year <= w.drinkUntil) return 'Drink soon'
  return 'Past best'
}

function hintFor(status: WindowStatus, w: DrinkWindow | null, year: number, hasVintage: boolean): string {
  if (!w) {
    if (status === 'Ready any time') return t('Open whenever you like')
    return t(hasVintage ? 'No rule for this type yet' : 'No estimate yet')
  }
  switch (status) {
    case 'Wait':
      return t('Too young. Drinkable from {a}, best from {b}', { a: w.drinkFrom, b: w.peakFrom })
    case 'Ready':
      return t('Can open now. Best from {year}', { year: w.peakFrom })
    case 'At peak':
      return w.peakTo === year ? t('Best now, last year at its best') : t('Best now, until {year}', { year: w.peakTo })
    case 'Drink soon':
      return t('Still good until {year}. Its best years are behind it', { year: w.drinkUntil })
    default:
      return t('Window closed in {year}', { year: w.drinkUntil })
  }
}

// What the app needs besides the bottle: the other bottles (to learn from similar wines)
// and how each cellar is stored. Set once per render by the app; tests pass their own.
export interface WindowContext {
  bottles: Bottle[]
  storage: Record<string, Storage>
}

let context: WindowContext = { bottles: [], storage: {} }
let cache = new WeakMap<object, { year: number; result: DrinkingWindow }>()

export function setWindowContext(bottles: Bottle[], cellars: Cellar[]) {
  context = { bottles, storage: Object.fromEntries(cellars.map((c) => [c.id, c.storage ?? 'Cool and steady'])) }
  cache = new WeakMap()
}

const STORAGE_SHARE: Record<Storage, number> = { 'Cool and steady': 0, 'Room temperature': 0.2, 'Warm or changing': 0.4 }
const MAX_LATER = 3

interface Verdict {
  age: AgeVerdict
  year: number
  date: string
}

// The most recent verdict on a bottle: only the latest one counts.
function verdictOf(b: Windowed): Verdict | null {
  const o = (b.openings ?? []).find((o) => o.age)
  return o ? { age: o.age!, year: Number(o.date.slice(0, 4)), date: o.date } : null
}

const shift = (w: DrinkWindow, n: number): DrinkWindow => ({
  drinkFrom: w.drinkFrom + n,
  peakFrom: w.peakFrom + n,
  peakTo: w.peakTo + n,
  drinkUntil: w.drinkUntil + n,
})

// Keeps the four years in order, pulling the earlier ones back when the end moved before them.
function inOrder(w: DrinkWindow): DrinkWindow {
  const peakTo = Math.min(w.peakTo, w.drinkUntil)
  const peakFrom = Math.min(w.peakFrom, peakTo)
  return { drinkFrom: Math.min(w.drinkFrom, peakFrom), peakFrom, peakTo, drinkUntil: w.drinkUntil }
}

// Found too young: later by enough to start its best years next year, at least 1 and at most 3 years.
export function laterBy(w: DrinkWindow, year: number): number {
  return Math.min(MAX_LATER, Math.max(1, year + 1 - w.peakFrom))
}

// Found past its best: it ends this year, and its best years ended last year.
export function endedBy(w: DrinkWindow, year: number): DrinkWindow {
  return inOrder({ ...w, peakTo: Math.min(w.peakTo, year - 1), drinkUntil: Math.min(w.drinkUntil, year) })
}

const producerKey = (p = '') =>
  p
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

// The same producer, type and level, in the same cellar, any vintage.
function similar(a: Windowed, b: Windowed): boolean {
  return (
    a.id !== b.id &&
    a.cellarId === b.cellarId &&
    Boolean(producerKey(a.producer)) &&
    producerKey(a.producer) === producerKey(b.producer) &&
    a.type === b.type &&
    a.tier === b.tier
  )
}

// The base window: the wine's own, or the style's. Before any verdict or storage.
function baseOf(b: Windowed): { dates: DrinkWindow | null; origin: 'label' | 'hand' | 'style' | null } {
  if (b.window) return { dates: b.window, origin: b.windowSource === 'hand' ? 'hand' : 'label' }
  const dates = styleWindow(b)
  return { dates, origin: dates ? 'style' : null }
}

function adjusted(b: Windowed, ctx: WindowContext): { dates: DrinkWindow | null; origin: 'label' | 'hand' | 'style' | null; notes: string[] } {
  const { dates: base, origin } = baseOf(b)
  if (!base || origin === 'hand') return { dates: base, origin, notes: [] }
  let dates = base
  const notes: string[] = []

  const own = verdictOf(b)
  if (own) {
    if (own.age === 'Too young') {
      const n = laterBy(base, own.year)
      dates = shift(base, n)
      notes.push(t('Moved {n} later: too young when opened in {year}.', { n: years(n), year: own.year }))
    } else if (own.age === 'Past its best') {
      dates = endedBy(base, own.year)
      notes.push(t('Shortened: past its best when opened in {year}.', { year: own.year }))
    }
  } else {
    // Learn from the latest verdict on a similar wine, by half as much.
    const from = ctx.bottles
      .filter((o) => similar(b, o))
      .map((o) => ({ o, v: verdictOf(o) }))
      .filter((x): x is { o: Bottle; v: Verdict } => x.v !== null)
      .sort((x, y) => y.v.date.localeCompare(x.v.date))[0]
    const theirs = from && baseOf(from.o)
    if (from && theirs?.dates && theirs.origin !== 'hand') {
      if (from.v.age === 'Too young') {
        const n = Math.floor(laterBy(theirs.dates, from.v.year) / 2)
        if (n > 0) {
          dates = shift(base, n)
          notes.push(t('Moved {n} later: a similar wine was too young in {year}.', { n: years(n), year: from.v.year }))
        }
      } else if (from.v.age === 'Past its best') {
        const n = Math.floor((theirs.dates.drinkUntil - endedBy(theirs.dates, from.v.year).drinkUntil) / 2)
        if (n > 0) {
          dates = inOrder({ ...base, peakTo: base.peakTo - n, drinkUntil: base.drinkUntil - n })
          notes.push(t('Shortened {n}: a similar wine was past its best in {year}.', { n: years(n), year: from.v.year }))
        }
      }
    }
  }

  const storage = (b.cellarId && ctx.storage[b.cellarId]) || 'Cool and steady'
  const share = STORAGE_SHARE[storage]
  if (share > 0 && b.vintage !== null) {
    const cut = (end: number) => (end > b.vintage! ? Math.max(1, Math.round((end - b.vintage!) * share)) : 0)
    const peakTo = Math.max(dates.peakFrom, dates.peakTo - cut(dates.peakTo))
    const drinkUntil = Math.max(peakTo, dates.drinkUntil - cut(dates.drinkUntil))
    const lost = dates.drinkUntil - drinkUntil
    if (lost > 0 || peakTo < dates.peakTo) {
      notes.push(t('Shortened {n} for {storage} storage.', { n: years(Math.max(lost, dates.peakTo - peakTo)), storage: t(storage).toLowerCase() }))
    }
    dates = { ...dates, peakTo, drinkUntil }
  }
  return { dates, origin, notes }
}

function whyOf(b: Windowed, origin: 'label' | 'hand' | 'style' | null, notes: string[], status: WindowStatus): string {
  let first: string
  if (origin === 'hand') first = t('Set by you.')
  else if (origin === 'label') first = t('Read from the label of this wine and vintage.')
  else if (origin === 'style') {
    const price = priceOf(b)
    const o = offsetsFor(b.type, b.region, b.tier, price)!
    const tier = levelOf(b.type, b.tier, price)
    const still = b.type === 'Red' || b.type === 'White'
    const what = !still ? t(b.type) : lang === 'pt' ? `${t(b.type)} ${t(tier)}, ${t(b.region)}` : `${t(b.region)} ${t(tier)} ${t(b.type)}`
    first = t('Rule of thumb for a {what}: drinkable {a} to {b} years after the vintage.', { what, a: o[0], b: o[3] })
    if (tier === 'Everyday' && b.tier !== tier) first += ' ' + t('A Reserva under {n} € is usually made to drink young.', { n: CHEAP_RESERVA })
    if (tier === 'Reserva' && b.tier !== tier) first += ' ' + t('A red from {n} € is usually made to keep.', { n: SERIOUS_RED })
  } else if (status === 'Ready any time') first = t('Aged before bottling, so it keeps without improving.')
  else if (b.vintage === null) first = t('Add a vintage to get an estimate.')
  else first = t('No rule for this type yet. Set a window by hand.')
  return [first, ...notes].join(' ')
}

export function drinkingWindow(bottle: Windowed, year = new Date().getFullYear(), ctx: WindowContext = context): DrinkingWindow {
  const hit = cache.get(bottle)
  if (ctx === context && hit && hit.year === year) return hit.result
  const result = compute(bottle, year, ctx)
  if (ctx === context) cache.set(bottle, { year, result })
  return result
}

function compute(bottle: Windowed, year: number, ctx: WindowContext): DrinkingWindow {
  const hasVintage = bottle.vintage !== null
  if (!bottle.window && STABLE.includes(bottle.type)) {
    const why = whyOf(bottle, null, [], 'Ready any time')
    return { status: 'Ready any time', dates: null, source: 'Its style', hint: hintFor('Ready any time', null, year, hasVintage), why }
  }
  const { dates, origin, notes } = adjusted(bottle, ctx)
  const source = origin === 'label' || origin === 'hand' ? 'This wine' : origin === 'style' ? 'Its style' : null
  if (bottle.hold) {
    return { status: 'Hold', dates, source, hint: t('Not to be opened'), why: whyOf(bottle, origin, notes, 'Hold') }
  }
  if (!dates) {
    return { status: 'Unknown', dates: null, source: null, hint: hintFor('Unknown', null, year, hasVintage), why: whyOf(bottle, null, [], 'Unknown') }
  }
  const status = statusOf(dates, year)
  return { status, dates, source, hint: hintFor(status, dates, year, hasVintage), why: whyOf(bottle, origin, notes, status) }
}

// Bottles to open first: in their last two years at their best, fading, or past their best.
// Earliest end first. Bottles kept on purpose are left out.
export function openFirst<T extends Bottle>(bottles: T[], year = new Date().getFullYear()): T[] {
  return bottles
    .filter((b) => b.quantity > 0)
    .map((b) => ({ b, w: drinkingWindow(b, year) }))
    .filter(
      ({ w }) =>
        w.status === 'Past best' || w.status === 'Drink soon' || (w.status === 'At peak' && w.dates!.peakTo - year <= 1),
    )
    .sort((x, y) => x.w.dates!.drinkUntil - y.w.dates!.drinkUntil)
    .map(({ b }) => b)
}

// Kept for the few places that only want the first ones.
export function closingFirst<T extends Bottle>(bottles: T[], year = new Date().getFullYear(), limit = 3): T[] {
  return openFirst(bottles, year).slice(0, limit)
}

export type Change = 'Reaches its best' | 'Last year at its best' | 'Last year to drink'

// What changes this calendar year and next, per bottle. Bottles kept on purpose are left out.
export function comingUp<T extends Bottle>(bottles: T[], year = new Date().getFullYear()): { bottle: T; year: number; change: Change }[] {
  const out: { bottle: T; year: number; change: Change }[] = []
  for (const b of bottles) {
    if (b.quantity <= 0) continue
    const w = drinkingWindow(b, year)
    if (w.status === 'Hold' || !w.dates) continue
    const events: [number, Change][] = [
      [w.dates.peakFrom, 'Reaches its best'],
      [w.dates.peakTo, 'Last year at its best'],
      [w.dates.drinkUntil, 'Last year to drink'],
    ]
    for (const [y, change] of events) if (y === year || y === year + 1) out.push({ bottle: b, year: y, change })
  }
  return out.sort((a, b) => a.year - b.year || a.bottle.name.localeCompare(b.bottle.name))
}
