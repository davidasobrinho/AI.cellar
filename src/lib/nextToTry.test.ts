import { describe, expect, it } from 'vitest'
import { shouldRefresh, usableTips } from './clarity'
import type { RatedWine } from './taste'

const tip = (style: string, stretch = false) => ({ style, producers: 'Quinta dos Roques', reason: 'You liked 4 of 5 Dão reds', stretch })
const disliked = { wine: 'Monte Velho 2019', stars: 2 } as RatedWine

describe('usableTips', () => {
  it('accepts three tips with one stretch', () => {
    expect(usableTips([tip('Dão Encruzado'), tip('Bairrada Baga'), tip('Madeira Verdelho', true)], [])).toBe(true)
  })
  it('refuses two stretches, missing reasons, or the wrong count', () => {
    expect(usableTips([tip('A', true), tip('B', true), tip('C')], [])).toBe(false)
    expect(usableTips([tip('A'), { ...tip('B'), reason: ' ' }, tip('C', true)], [])).toBe(false)
    expect(usableTips([tip('A'), tip('B', true)], [])).toBe(false)
  })
  it('refuses a wine the person rated 1 or 2 stars', () => {
    expect(usableTips([tip('Monte Velho 2019 from Esporão'), tip('B'), tip('C', true)], [disliked])).toBe(false)
  })
})

describe('shouldRefresh', () => {
  it('asks again after a week, not before', () => {
    const now = new Date('2026-12-23T12:00:00Z')
    expect(shouldRefresh({ about: '', tastings: [] }, now)).toBe(true)
    expect(shouldRefresh({ about: '', tastings: [], nextToTry: { date: '2026-12-20T12:00:00Z', tips: [] } }, now)).toBe(false)
    expect(shouldRefresh({ about: '', tastings: [], nextToTry: { date: '2026-12-15T12:00:00Z', tips: [] } }, now)).toBe(true)
  })
})
