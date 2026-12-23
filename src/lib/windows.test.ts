import { describe, expect, it } from 'vitest'
import type { Bottle } from '../types'
import { cellarValue, priceBand } from './price'
import { changeOpening, changeOpinion, feeling, openBottle, ratedWines, starsOf, toRate, undoOpening } from './taste'
import { closingFirst, comingUp, drinkingWindow, endedBy, laterBy, openFirst } from './windows'
import type { WindowContext } from './windows'
import type { Opening } from '../types'

const bottle = (over: Partial<Bottle>): Bottle => ({
  id: 'x',
  cellarId: 'main',
  producer: 'P',
  name: 'N',
  vintage: 2020,
  type: 'Red',
  region: 'Alentejo',
  tier: 'Everyday',
  quantity: 1,
  priceToday: null,
  pricePaid: null,
  location: '',
  notes: '',
  openings: [],
  addedAt: '',
  ...over,
})

describe('drinkingWindow', () => {
  it('moves an everyday red through the five states', () => {
    const b = bottle({ vintage: 2020 })
    expect(drinkingWindow(b, 2020).status).toBe('Wait')
    expect(drinkingWindow(b, 2021).status).toBe('Ready')
    expect(drinkingWindow(b, 2023).status).toBe('At peak')
    expect(drinkingWindow(b, 2027).status).toBe('Drink soon')
    expect(drinkingWindow(b, 2030).status).toBe('Past best')
  })

  it('keeps a Douro reserva red longer than an Alentejo one', () => {
    const douro = drinkingWindow(bottle({ region: 'Douro', tier: 'Reserva' }))
    const alentejo = drinkingWindow(bottle({ region: 'Alentejo', tier: 'Reserva' }))
    expect(douro.dates!.drinkUntil).toBeGreaterThan(alentejo.dates!.drinkUntil)
  })

  it('prefers a window set for the wine over the style estimate', () => {
    const own = { drinkFrom: 2030, peakFrom: 2035, peakTo: 2045, drinkUntil: 2055 }
    const w = drinkingWindow(bottle({ vintage: 2020, window: own }), 2026)
    expect(w.status).toBe('Wait')
    expect(w.source).toBe('This wine')
    expect(w.hint).toBe('Too young. Drinkable from 2030, best from 2035')
    expect(w.why).toBe('Read from the label of this wine and vintage.')
  })

  it('gives no dates to cask-aged wines', () => {
    const w = drinkingWindow(bottle({ type: 'Madeira', vintage: null }))
    expect(w.status).toBe('Ready any time')
    expect(w.dates).toBeNull()
  })

  it('is unknown without a vintage', () => {
    expect(drinkingWindow(bottle({ vintage: null })).status).toBe('Unknown')
  })
})

describe('closingFirst', () => {
  it('lists fading bottles by closing year and leaves out young, mid-peak and empty ones', () => {
    const list = closingFirst(
      [
        bottle({ id: 'mid-peak', vintage: 2023 }),
        bottle({ id: 'last-peak-year', vintage: 2021 }),
        bottle({ id: 'fading', vintage: 2019 }),
        bottle({ id: 'young', vintage: 2026 }),
        bottle({ id: 'empty', vintage: 2019, quantity: 0 }),
      ],
      2026,
    )
    expect(list.map((b) => b.id)).toEqual(['fading', 'last-peak-year'])
  })
})

describe('stars', () => {
  it('reads old Liked / OK / Disliked ratings as 4, 3 and 2 stars', () => {
    expect(starsOf({ rating: 'Liked' })).toBe(4)
    expect(starsOf({ rating: 'OK' })).toBe(3)
    expect(starsOf({ rating: 'Disliked' })).toBe(2)
    expect(starsOf({ stars: 5, rating: 'Disliked' })).toBe(5)
    expect(starsOf({})).toBeNull()
  })

  it('counts 4 and 5 stars as liked and 1 and 2 as disliked', () => {
    expect([1, 2, 3, 4, 5].map(feeling)).toEqual(['Disliked', 'Disliked', 'OK', 'Liked', 'Liked'])
  })

  it('puts journal wines and rated cellar bottles together', () => {
    const opened = bottle({ id: 'b', openings: [{ date: '2026-01-01', stars: 5, note: '' }] })
    const tried = { id: 't', date: '2026-02-01', wine: 'X', type: 'White', region: 'Dão', stars: 2, tags: [], note: '' } as const
    const rated = ratedWines([opened], [{ ...tried, tags: [] }])
    expect(rated.map((r) => [r.key, r.rating])).toEqual([
      ['t', 'Disliked'],
      ['b:2026-01-01', 'Liked'],
    ])
  })
})

describe('price', () => {
  it('bands prices at 10 and 30 euros', () => {
    expect(priceBand(9.99)).toBe('green')
    expect(priceBand(10)).toBe('blue')
    expect(priceBand(30)).toBe('blue')
    expect(priceBand(30.01)).toBe('red')
    expect(priceBand(null)).toBeNull()
  })

  it('values only priced bottles', () => {
    const v = cellarValue([
      bottle({ priceToday: 8, quantity: 2 }),
      bottle({ priceToday: 40, quantity: 1 }),
      bottle({ priceToday: null, quantity: 3 }),
    ])
    expect(v).toEqual({ bottles: 6, pricedBottles: 3, total: 56, average: 56 / 3 })
  })
})

describe('opening and rating in any order', () => {
  const stars = (b: Bottle) => ratedWines([b], []).map((r) => r.stars)

  it('counts a rating given first once, before and after opening', () => {
    const first = changeOpinion(bottle({ quantity: 1 }), 'a', { stars: 4 })
    expect(stars(first)).toEqual([4])
    const opened = openBottle(first, 'b')
    expect(stars(opened)).toEqual([4])
    expect([opened.quantity, opened.openings[0].date, opened.opinion]).toEqual([0, 'b', null])
  })

  it('counts a rating given after opening, and keeps it when the opening is undone', () => {
    const opened = openBottle(bottle({ quantity: 1 }), 'a')
    expect(stars(opened)).toEqual([])
    const rated = changeOpening(opened, 'a', { stars: 5 })
    expect(stars(rated)).toEqual([5])
    expect(stars(undoOpening(rated))).toEqual([5])
    expect(undoOpening(rated).quantity).toBe(1)
    expect(undoOpening(opened).opinion).toBeNull()
  })

  it('forgets a rating that is taken back', () => {
    const b = changeOpinion(bottle({}), 'a', { stars: 4 })
    expect(changeOpinion(b, 'b', { stars: null }).opinion).toBeNull()
  })
})

describe('rating a bottle after opening it', () => {
  const opened = bottle({
    quantity: 0,
    openings: [
      { date: '2026-12-19T20:00:00Z', stars: null, note: '', tags: [] },
      { date: '2026-12-01T20:00:00Z', stars: 3, note: 'ok', tags: [] },
    ],
  })

  it('waits to be rated, and reaches the palate once it is', () => {
    expect(toRate([opened]).map((r) => r.opening.date)).toEqual(['2026-12-19T20:00:00Z'])
    const after = changeOpening(opened, '2026-12-19T20:00:00Z', { stars: 5 })
    expect(toRate([after])).toEqual([])
    expect(ratedWines([after], []).map((r) => r.stars)).toEqual([5, 3])
    expect(after.quantity).toBe(0)
  })
})

const opened = (date: string, age: Opening['age']): Opening => ({ date, note: '', stars: null, rating: null, age })
const ctx = (bottles: Bottle[], storage: WindowContext['storage'] = {}): WindowContext => ({ bottles, storage })
// Douro reserva red 2019: rule of thumb 2022, 2024, 2032 (10 x 1.25 = 12.5, rounded 13), 2038 (15 x 1.25 = 18.75, rounded 19).
const douro = (over: Partial<Bottle> = {}) => bottle({ id: 'd', region: 'Douro', tier: 'Reserva', vintage: 2019, producer: 'Symington', ...over })

describe('why a window is what it is', () => {
  it('names the rule of thumb, a hand-set window and a missing vintage', () => {
    expect(drinkingWindow(douro(), 2026, ctx([])).why).toBe('Rule of thumb for a Douro Reserva Red: drinkable 3 to 19 years after the vintage.')
    const own = { drinkFrom: 2022, peakFrom: 2024, peakTo: 2030, drinkUntil: 2035 }
    expect(drinkingWindow(douro({ window: own, windowSource: 'hand' }), 2026, ctx([])).why).toBe('Set by you.')
    const none = drinkingWindow(douro({ vintage: null }), 2026, ctx([]))
    expect(none.status).toBe('Unknown')
    expect(none.why).toBe('Add a vintage to get an estimate.')
  })

  it('says when there is no rule for the type, rather than asking for a vintage', () => {
    const w = drinkingWindow(bottle({ type: 'Other' as Bottle['type'], vintage: 2020 }), 2026, ctx([]))
    expect(w.status).toBe('Unknown')
    expect(w.hint).toBe('No rule for this type yet')
  })

  it('reads should and could in each hint', () => {
    expect(drinkingWindow(douro(), 2023, ctx([])).hint).toBe('Can open now. Best from 2024')
    expect(drinkingWindow(douro(), 2026, ctx([])).hint).toBe('Best now, until 2032')
    expect(drinkingWindow(douro(), 2035, ctx([])).hint).toBe('Still good until 2038. Its best years are behind it')
  })
})

describe('learning from a verdict', () => {
  it('moves the bottle later when found too young, capped at 3 years', () => {
    expect(laterBy({ drinkFrom: 2016, peakFrom: 2018, peakTo: 2026, drinkUntil: 2032 }, 2026)).toBe(3)
    expect(laterBy({ drinkFrom: 2025, peakFrom: 2027, peakTo: 2030, drinkUntil: 2032 }, 2026)).toBe(1)
    const w = drinkingWindow(douro({ openings: [opened('2026-03-01', 'Too young')] }), 2026, ctx([]))
    expect(w.dates).toEqual({ drinkFrom: 2025, peakFrom: 2027, peakTo: 2035, drinkUntil: 2041 })
    expect(w.status).toBe('Ready')
    expect(w.why).toContain('Moved 3 years later: too young when opened in 2026.')
  })

  it('ends the window when found past its best, keeping the years in order', () => {
    expect(endedBy({ drinkFrom: 2028, peakFrom: 2030, peakTo: 2035, drinkUntil: 2040 }, 2026)).toEqual({
      drinkFrom: 2025,
      peakFrom: 2025,
      peakTo: 2025,
      drinkUntil: 2026,
    })
    const w = drinkingWindow(douro({ openings: [opened('2026-03-01', 'Past its best')] }), 2026, ctx([]))
    expect(w.dates).toEqual({ drinkFrom: 2022, peakFrom: 2024, peakTo: 2025, drinkUntil: 2026 })
    expect(w.status).toBe('Drink soon')
  })

  it('never lengthens a window that already ended', () => {
    const w = endedBy({ drinkFrom: 2010, peakFrom: 2012, peakTo: 2015, drinkUntil: 2020 }, 2026)
    expect(w.drinkUntil).toBe(2020)
  })

  it('counts only the latest verdict, and just right moves nothing', () => {
    const b = douro({ openings: [opened('2026-05-01', 'Just right'), opened('2025-01-01', 'Too young')] })
    expect(drinkingWindow(b, 2026, ctx([])).dates!.peakFrom).toBe(2024)
  })

  it('never moves a window set by hand', () => {
    const own = { drinkFrom: 2022, peakFrom: 2024, peakTo: 2030, drinkUntil: 2035 }
    const b = douro({ window: own, windowSource: 'hand', openings: [opened('2026-03-01', 'Too young')] })
    expect(drinkingWindow(b, 2026, ctx([])).dates).toEqual(own)
  })

  it('moves the same producer, type and level in the same cellar by half', () => {
    const found = douro({ id: 'a', vintage: 2019, openings: [opened('2026-03-01', 'Too young')] })
    const sibling = douro({ id: 'b', vintage: 2017, producer: '  SYMINGTON ' })
    const other = douro({ id: 'c', vintage: 2017, cellarId: 'elsewhere' })
    const all = [found, sibling, other]
    expect(drinkingWindow(sibling, 2026, ctx(all)).dates!.peakFrom).toBe(2023)
    expect(drinkingWindow(other, 2026, ctx(all)).dates!.peakFrom).toBe(2022)
  })
})

describe('storage', () => {
  it('shortens the end of the window for room temperature, at least a year', () => {
    const w = drinkingWindow(douro(), 2026, ctx([], { main: 'Room temperature' }))
    expect(w.dates).toEqual({ drinkFrom: 2022, peakFrom: 2024, peakTo: 2029, drinkUntil: 2034 })
    expect(w.why).toContain('for room temperature storage')
    const rose = drinkingWindow(bottle({ type: 'Rosé', vintage: 2024 }), 2025, ctx([], { main: 'Room temperature' }))
    expect(rose.dates!.peakTo).toBe(2025)
  })

  it('leaves cool storage and hand-set windows alone', () => {
    expect(drinkingWindow(douro(), 2026, ctx([], { main: 'Cool and steady' })).dates!.peakTo).toBe(2032)
    const own = { drinkFrom: 2022, peakFrom: 2024, peakTo: 2030, drinkUntil: 2035 }
    expect(drinkingWindow(douro({ window: own, windowSource: 'hand' }), 2026, ctx([], { main: 'Warm or changing' })).dates).toEqual(own)
  })
})

describe('open first and coming up', () => {
  const everyday = (id: string, vintage: number, over: Partial<Bottle> = {}) => bottle({ id, vintage, ...over })
  it('lists every closing bottle, earliest end first, and leaves kept bottles out', () => {
    const list = [everyday('late', 2021), everyday('early', 2018), everyday('young', 2025), everyday('kept', 2018, { hold: true })]
    expect(openFirst(list, 2026).map((b) => b.id)).toEqual(['early', 'late'])
  })

  it('flags every bottle at least a year before it passes its best (early warning)', () => {
    for (let vintage = 2000; vintage <= 2026; vintage++) {
      for (const tier of ['Everyday', 'Reserva', 'Grande Reserva or top'] as const) {
        const b = bottle({ vintage, tier })
        const w = drinkingWindow(b, 2026)
        if (w.dates && w.dates.drinkUntil === 2026) {
          expect(openFirst([b], 2025).length).toBe(1)
        }
      }
    }
  })

  it('says what changes this year and next', () => {
    const changes = comingUp([everyday('a', 2024)], 2026)
    expect(changes).toEqual([
      { bottle: expect.objectContaining({ id: 'a' }), year: 2026, change: 'Reaches its best' },
    ])
  })
})
