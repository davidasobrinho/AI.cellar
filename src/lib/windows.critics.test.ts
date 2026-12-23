import { describe, expect, it } from 'vitest'
import type { Region, Tier, WineType } from '../types'
import { styleWindow } from './windows'

// Portuguese wines with a drinking window published by Decanter's critics, checked
// against the app's rule of thumb. A critic's window starts when it was tasted and
// ends when the wine should be drunk by, so its end is compared with the end of the
// app's best period. Prices are approximate shelf prices, only where known.
type Case = [wine: string, type: WineType, region: Region, tier: Tier, vintage: number, from: number, until: number, price?: number]
const R = 'Reserva', E = 'Everyday', T = 'Grande Reserva or top'

const CRITICS: Case[] = [
  ['Boas Quintas Opta Reserva', 'Red', 'Dão', R, 2017, 2021, 2024, 8],
  ['Boas Quintas Agenda Tinto', 'Red', 'Dão', E, 2019, 2021, 2023],
  ['Mimo Moutinho Tinto', 'Red', 'Dão', E, 2019, 2021, 2023],
  ['Opta Reserva', 'Red', 'Dão', R, 2019, 2022, 2026, 8],
  ['Quinta do Passadouro Reserva', 'Red', 'Douro', R, 2012, 2016, 2027],
  ['Quinta de la Rosa Reserva', 'Red', 'Douro', R, 2012, 2015, 2023],
  ['Quinta de Fafide Reserva', 'Red', 'Douro', R, 2020, 2022, 2026],
  ['Quinta do Infantado Reserva', 'Red', 'Douro', R, 2008, 2013, 2020],
  ['Quinta do Passadouro', 'Red', 'Douro', E, 2014, 2017, 2025, 18],
  ['Quinta das Bágeiras Garrafeira', 'Red', 'Bairrada', T, 2017, 2022, 2040],
  ['Luís Pato Vinha Pan', 'Red', 'Bairrada', T, 2017, 2022, 2037],
  ['Quinta das Bágeiras Avô Fausto', 'Red', 'Bairrada', R, 2019, 2022, 2032],
  ['Vadio Tinto', 'Red', 'Bairrada', R, 2018, 2022, 2032],
  ['Vadio Tinto', 'Red', 'Bairrada', R, 2013, 2018, 2026],
  ['Filipa Pato & William Wouters DNMC Baga', 'Red', 'Bairrada', E, 2021, 2022, 2024],
  ['Niepoort Nat Cool Baga', 'Red', 'Bairrada', E, 2020, 2022, 2024],
  ['Esporão Reserva', 'Red', 'Alentejo', R, 2021, 2024, 2027, 16],
  ['Esporão Reserva', 'Red', 'Alentejo', R, 2019, 2023, 2033, 16],
  ['Esporão Reserva', 'Red', 'Alentejo', R, 2013, 2016, 2023, 16],
  ['Herdade de São Miguel Reserva', 'Red', 'Alentejo', R, 2012, 2016, 2026],
  ['Monte da Ravasqueira Reserva', 'Red', 'Alentejo', R, 2013, 2016, 2026],
  ['Cortes de Cima Reserva', 'Red', 'Alentejo', R, 2011, 2016, 2025],
  ["Terra d'Alter Reserva", 'Red', 'Alentejo', R, 2013, 2016, 2021],
  ['Almocreve Reserva', 'Red', 'Alentejo', R, 2020, 2024, 2025, 4],
  ['Aveleda Alvarinho', 'White', 'Vinho Verde', E, 2023, 2024, 2026],
  ['Mimo Moutinho Encruzado', 'White', 'Dão', E, 2021, 2022, 2024],
  ['Quinta dos Roques Encruzado', 'White', 'Dão', R, 2017, 2019, 2023],
  ["Taylor's LBV", 'LBV Port', 'Douro', E, 2017, 2022, 2035],
]

const app = CRITICS.map(([wine, type, region, tier, vintage, from, until, price]) => ({
  wine: `${wine} ${vintage}`,
  from,
  until,
  w: styleWindow({ type, region, tier, vintage, window: null, hold: false, priceToday: price ?? null })!,
}))

describe('drinking windows against critics', () => {
  it('ends the best period within 3 years of the critics, on average', () => {
    const gap = app.reduce((s, a) => s + Math.abs(a.w.peakTo - a.until), 0) / app.length
    expect(gap).toBeLessThanOrEqual(2.5)
  })
  it('never says a wine is over while critics still drink it', () => {
    expect(app.filter((a) => a.w.drinkUntil < a.until).map((a) => a.wine)).toEqual([])
  })
  it('never says wait when critics already drink it', () => {
    expect(app.filter((a) => a.w.drinkFrom > a.from + 1).map((a) => a.wine)).toEqual([])
  })
  it('puts the best period past the critics by more than 3 years for at most 2 wines', () => {
    expect(app.filter((a) => a.w.peakTo > a.until + 3).map((a) => a.wine).length).toBeLessThanOrEqual(2)
  })
})

describe('price corrects the level of a red', () => {
  const base = { type: 'Red' as const, region: 'Dão' as const, vintage: 2020, window: null, hold: false }
  const everyday = styleWindow({ ...base, tier: 'Everyday' })
  const reserva = styleWindow({ ...base, tier: 'Reserva' })
  it('a Reserva under 10 euros gets the everyday window', () => {
    expect(styleWindow({ ...base, tier: 'Reserva', priceToday: 7 })).toEqual(everyday)
  })
  it('an everyday red from 15 euros gets the Reserva window', () => {
    expect(styleWindow({ ...base, tier: 'Everyday', pricePaid: 18 })).toEqual(reserva)
  })
  it('without a price the label decides', () => {
    expect(styleWindow({ ...base, tier: 'Reserva', priceToday: null })).toEqual(reserva)
  })
  it('a white keeps its label whatever the price', () => {
    const w = { ...base, type: 'White' as const, tier: 'Reserva' as const }
    expect(styleWindow({ ...w, priceToday: 5 })).toEqual(styleWindow(w))
  })
})
