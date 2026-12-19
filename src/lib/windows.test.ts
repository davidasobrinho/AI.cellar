import { describe, expect, it } from 'vitest'
import type { Bottle } from '../types'
import { cellarValue, priceBand } from './price'
import { changeOpening, changeOpinion, feeling, openBottle, ratedWines, starsOf, toRate, undoOpening } from './taste'
import { closingFirst, drinkingWindow } from './windows'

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
    expect(w.hint).toBe('Ready in 4 years (2030)')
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
