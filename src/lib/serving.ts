import type { Bottle } from '../types'
import { styleStructure } from './structure'
import { t } from './i18n'
import type { DrinkingWindow } from './windows'

type Servable = Pick<Bottle, 'type' | 'region' | 'tier' | 'vintage' | 'quantity'> & { structure?: Bottle['structure'] }

// Practical tips for opening this bottle, decided by fixed rules at no AI cost.
// Temperature from type and build; decanting from age and tannin; and, with several
// bottles not yet at their best, a nudge to open one and see how it is going.
export function servingTips(bottle: Servable, w: DrinkingWindow, year = new Date().getFullYear()): string[] {
  const s = bottle.structure ?? styleStructure(bottle, year)
  const age = bottle.vintage === null ? null : year - bottle.vintage
  const tips: string[] = []

  const temp = temperature(bottle.type, s.body, s.tannin, s.oak)
  if (temp) tips.push(t('Serve at {range}.', { range: temp }))

  const red = bottle.type === 'Red' || bottle.type === 'Vintage Port'
  if (bottle.type === 'Vintage Port' && age !== null && age >= 5) {
    tips.push(t('It throws a sediment: stand it upright a day before and decant it.'))
  } else if (red && age !== null && age >= 12) {
    tips.push(t('An older bottle: stand it upright a day before, pour gently off the sediment and drink it soon after opening.'))
  } else if (red && s.tannin >= 3 && (w.status === 'Wait' || w.status === 'Ready')) {
    tips.push(t('Still young and firm: decant it 30 to 60 minutes before serving.'))
  } else if (bottle.type === 'White' && (s.body >= 4 || s.oak >= 3) && age !== null && age <= 4) {
    tips.push(t('A rich white opens up with 20 minutes in a decanter or a large glass.'))
  }

  if (w.dates && bottle.quantity >= 2 && w.status === 'Ready') {
    tips.push(t('You have {n}: open one now to see how it is going, and keep the rest for {year}.', { n: bottle.quantity, year: w.dates.peakFrom }))
  }
  return tips
}

function temperature(type: Bottle['type'], body: number, tannin: number, oak: number): string | null {
  switch (type) {
    case 'Sparkling':
      return '6–8 °C'
    case 'Rosé':
    case 'Moscatel':
      return '8–10 °C'
    case 'White':
      return body >= 4 || oak >= 3 ? '10–12 °C' : '8–10 °C'
    case 'Red':
      return body >= 4 || tannin >= 4 ? '16–18 °C' : body <= 2 && tannin <= 2 ? '12–14 °C' : '14–16 °C'
    case 'Vintage Port':
    case 'LBV Port':
      return '16–18 °C'
    case 'Tawny or other Port':
    case 'Madeira':
      return '12–14 °C'
    default:
      return null
  }
}
