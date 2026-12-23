import { describe, expect, it } from 'vitest'
import { clarity, grapesOf, hitRate, preferences } from './clarity'
import type { RatedWine } from './taste'
import type { Bottle, Tasting } from '../types'

let n = 0
const r = (stars: number, grapes = '', region = 'Douro', said = false): RatedWine => ({
  key: `k${n++}`,
  date: '2026-01-01',
  wine: 'W',
  type: 'Red',
  region,
  grapes,
  stars,
  rating: stars >= 4 ? 'Liked' : stars === 3 ? 'OK' : 'Disliked',
  tags: said ? ['Fresh'] : [],
  note: '',
  bottleId: null,
  wantToBuy: false,
  structure: { body: 3, tannin: 3, acidity: 3, oak: 2, fruit: 3, age: 2 },
})

describe('clarity', () => {
  it('is not clear with fifteen middling wines and no words', () => {
    const c = clarity(Array.from({ length: 15 }, () => r(3)))
    expect(c.lines[0].done).toBe(true)
    expect(c.lines[1].done).toBe(false)
    expect(c.clear).toBe(false)
  })
  it('is clear once all four lines are met', () => {
    const rated = [
      ...Array.from({ length: 6 }, () => r(5, 'Touriga Nacional', 'Dão', true)),
      ...Array.from({ length: 3 }, () => r(2, 'Syrah', 'Alentejo', true)),
      ...Array.from({ length: 6 }, () => r(3, 'Baga', 'Bairrada')),
    ]
    expect(clarity(rated).clear).toBe(true)
  })
})

describe('preferences', () => {
  it('ranks liked and disliked grapes and regions, matching without case or accents', () => {
    const rated = [r(5, 'Touriga Nacional, Jaen', 'Dão'), r(4, 'touriga nacional', 'Dão'), r(2, 'Syrah', 'Alentejo'), r(1, 'Syrah', 'Alentejo'), r(5, 'Baga')]
    const p = preferences(rated)
    expect(p.likes.map((g) => g.name)).toEqual(['Dão', 'Touriga Nacional'])
    expect(p.likes[0]).toMatchObject({ liked: 2, of: 2 })
    expect(p.avoids.map((g) => g.name)).toEqual(['Alentejo', 'Syrah'])
  })
  it('splits grapes written in Portuguese or English', () => {
    expect(grapesOf('Touriga Nacional e Tinta Roriz')).toEqual(['Touriga Nacional', 'Tinta Roriz'])
    expect(grapesOf('Arinto; Encruzado / Bical')).toEqual(['Arinto', 'Encruzado', 'Bical'])
  })
})

describe('hitRate', () => {
  const bottle = (id: string, openings: Bottle['openings']) => ({ id, openings }) as Bottle
  it('counts a cellar pick opened and rated afterwards, and a bought pick rated in the journal', () => {
    const picks = [
      { date: '2026-03-01', wine: 'A', bottleId: 'b1' },
      { date: '2026-02-01', wine: 'B', bottleId: 'b2' },
      { date: '2026-01-01', wine: 'Encruzado', bottleId: '' },
    ]
    const bottles = [
      bottle('b1', [{ date: '2026-03-02', stars: 5, note: '', tags: [] }]),
      bottle('b2', [{ date: '2026-01-15', stars: 5, note: '', tags: [] }, { date: '2026-02-10', stars: 2, note: '', tags: [] }]),
    ]
    const journal = [{ id: 'j', pick: '2026-01-01', stars: 4 } as Tasting]
    expect(hitRate(picks, bottles, journal)).toEqual({ matched: 3, liked: 2 })
  })
  it('ignores picks not rated yet', () => {
    expect(hitRate([{ date: '2026-03-01', wine: 'A', bottleId: 'b1' }], [bottle('b1', [])], [])).toEqual({ matched: 0, liked: 0 })
  })
})

describe('byType', () => {
  it('counts liked wines per type, for types rated twice or more', async () => {
    const { byType } = await import('./taste')
    const r = (type: string, stars: number) => ({ type, stars }) as unknown as import('./taste').RatedWine
    expect(byType([r('White', 5), r('White', 2), r('White', 4), r('Red', 5), r('Rosé', 3)])).toEqual(['By type: White: liked 2 of 3'])
  })
})
