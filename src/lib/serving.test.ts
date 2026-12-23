import { describe, expect, it } from 'vitest'
import { servingTips } from './serving'
import type { DrinkingWindow } from './windows'

const w = (status: DrinkingWindow['status'], peakFrom = 2028): DrinkingWindow => ({
  status,
  dates: { drinkFrom: 2024, peakFrom, peakTo: 2032, drinkUntil: 2036 },
  source: 'Its style',
  hint: '',
  why: '',
})
const base = { region: 'Douro' as const, tier: 'Reserva' as const, quantity: 1 }

describe('servingTips', () => {
  it('serves a young reserva red warm and decants it', () => {
    const tips = servingTips({ ...base, type: 'Red', vintage: 2022 }, w('Ready'), 2026)
    expect(tips[0]).toBe('Serve at 16–18 °C.')
    expect(tips[1]).toMatch(/decant it 30 to 60 minutes/)
  })
  it('handles an old red for its sediment', () => {
    const tips = servingTips({ ...base, type: 'Red', vintage: 2010 }, w('At peak'), 2026)
    expect(tips[1]).toMatch(/upright a day before/)
  })
  it('chills a light white and says nothing about decanting', () => {
    const tips = servingTips({ ...base, region: 'Vinho Verde', tier: 'Everyday', type: 'White', vintage: 2024 }, w('At peak'), 2026)
    expect(tips).toEqual(['Serve at 8–10 °C.'])
  })
  it('suggests opening one to check when several are not yet at their best', () => {
    const tips = servingTips({ ...base, type: 'Red', vintage: 2022, quantity: 3 }, w('Ready', 2028), 2026)
    expect(tips.at(-1)).toBe('You have 3: open one now to see how it is going, and keep the rest for 2028.')
  })
  it('does not nudge with a single bottle or once at its best', () => {
    expect(servingTips({ ...base, type: 'Red', vintage: 2022 }, w('Ready'), 2026).join()).not.toMatch(/You have/)
    expect(servingTips({ ...base, type: 'Red', vintage: 2018, quantity: 3 }, w('At peak'), 2026).join()).not.toMatch(/You have/)
  })
})
