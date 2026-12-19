import { Schema } from 'firebase/ai'
import { REGIONS, TIERS, WINE_TYPES } from '../types'
import type { Bottle } from '../types'
import { AiError, aiEnabled, generateJson } from './ai'
import { styleStructure } from './structure'
import { lang } from './i18n'

// Reads one or two label photos with Gemini.
export const scanEnabled = aiEnabled

export type ScannedBottle = Pick<
  Bottle,
  'producer' | 'name' | 'vintage' | 'type' | 'region' | 'tier' | 'grapes' | 'window' | 'label' | 'notes' | 'structure'
>

const text = (description: string) => Schema.string({ description })
const year = (description: string) => Schema.integer({ description })
const scale = (description: string) => Schema.integer({ description: `${description}. Your estimate for this wine` })

// What can be read or estimated for any wine, from its front label alone.
const wineFields = {
    producer: text('The company behind the wine, such as Symington, Sogrape or Esporão. Empty if it is the same as the estate in the name'),
    name: text('The wine as a shop or Vivino lists it, with its estate or brand and without the vintage: "Altano Reserva", "Soalheiro Alvarinho", "Quinta dos Carvalhais Reserva", "Valle Pradinhos"'),
    vintage: year('Harvest year. 0 when the label shows none'),
    type: Schema.enumString({ enum: [...WINE_TYPES] }),
    region: Schema.enumString({
      enum: [...REGIONS],
      description: 'Portuguese wine region. "Outside Portugal" for any foreign wine',
    }),
    tier: Schema.enumString({
      enum: [...TIERS],
      description: 'Level of the wine. Everyday unless the label or the wine itself says otherwise',
    }),
    grapes: text('Comma-separated grape varieties. Empty if not printed and not known'),
    drinkFrom: year('Estimated first year the wine is enjoyable. 0 if it cannot be estimated'),
    peakFrom: year('Estimated start of peak drinking. 0 if it cannot be estimated'),
    peakTo: year('Estimated end of peak drinking. 0 if it cannot be estimated'),
    drinkUntil: year('Estimated last good year. 0 if it cannot be estimated'),
    note: text(`One short sentence on style and what to expect, in ${lang === 'pt' ? 'European Portuguese' : 'English'}`),
    body: scale('Body, from 1 light to 5 full'),
    tannin: scale('Tannin, from 1 soft or none to 5 firm'),
    acidity: scale('Acidity, from 1 round to 5 very fresh'),
    oak: scale('Oak, from 1 none to 5 marked'),
    fruit: scale('Fruit, from 1 lean and savoury to 5 ripe and fruit-forward'),
}

const schema = Schema.object({
  properties: {
    ...wineFields,
    designation: text('For example DOC Douro or Vinho Regional Alentejano. Empty if not printed'),
    classification: text('For example Reserva or Grande Reserva. Empty if none'),
    subRegion: text('Sub-region or vineyard. Empty if none'),
    alcohol: Schema.number({ description: 'Alcohol % vol. 0 if not visible' }),
    volume: text('For example 750 ml. Empty if not visible'),
    ageing: text('Barrel or bottle ageing as printed. Empty if none'),
    closure: text('Natural cork, technical cork, screwcap and so on. Best guess'),
    lot: text('Lot number. Empty if not visible'),
    bottledBy: text('Bottler name and town. Empty if not visible'),
    serveAt: text('Serving temperature, for example 16–18 °C'),
    decant: text('Decanting advice. Empty if not needed'),
    backLabel: text(`Tasting text from the back label, in ${lang === 'pt' ? 'European Portuguese' : 'English'}. Empty if there is none`),
  },
})

const SYSTEM = `You are a Portuguese wine expert reading bottle labels for a private cellar.
Transcribe what is printed exactly. Never invent a producer or a wine name: if the label cannot be read, leave the field empty.
For what is not printed (drinking window, serving temperature, decanting, closure), give your best expert estimate for this specific wine and vintage, assuming good storage.
The current year is ${new Date().getFullYear()}.`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- shaped by the schemas above
type Read = any

// An answer can leave a field out, and Firestore refuses to save a missing one.
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const oneOf = <T,>(all: readonly T[], v: unknown, otherwise: T) => (all.includes(v as T) ? (v as T) : otherwise)

function toBottle(r: Read): Omit<ScannedBottle, 'label'> {
  const type = oneOf(WINE_TYPES, r.type, 'Red')
  const region = oneOf(REGIONS, r.region, 'Douro')
  const hasWindow = r.drinkFrom > 0 && r.peakFrom >= r.drinkFrom && r.peakTo >= r.peakFrom && r.drinkUntil >= r.peakTo

  return {
    producer: str(r.producer),
    name: str(r.name),
    vintage: r.vintage > 0 ? r.vintage : null,
    type,
    region,
    tier: oneOf(TIERS, r.tier, 'Everyday'),
    grapes: str(r.grapes),
    structure: [r.body, r.tannin, r.acidity, r.oak, r.fruit].every((n) => n >= 1 && n <= 5)
      ? {
          body: r.body,
          tannin: r.tannin,
          acidity: r.acidity,
          oak: r.oak,
          fruit: r.fruit,
          // Maturity follows from the vintage, so it is not asked of the model.
          age: styleStructure({ type, region, vintage: r.vintage > 0 ? r.vintage : null }).age,
        }
      : null,
    notes: str(r.note),
    window: hasWindow
      ? { drinkFrom: r.drinkFrom, peakFrom: r.peakFrom, peakTo: r.peakTo, drinkUntil: r.drinkUntil }
      : null,
  }
}

export async function scanLabel(photos: string[]): Promise<ScannedBottle> {
  const r = await generateJson<Read>(
    SYSTEM,
    schema,
    'Read these wine label photos (front and/or back) and fill in the cellar record.',
    photos,
    (a) => typeof a.name === 'string' && typeof a.producer === 'string',
  )
  if (!r.name && !r.producer) throw new AiError('nolabel')
  return {
    ...toBottle(r),
    label: {
      designation: str(r.designation),
      classification: str(r.classification),
      subRegion: str(r.subRegion),
      alcohol: r.alcohol > 0 ? r.alcohol : null,
      volume: str(r.volume),
      ageing: str(r.ageing),
      closure: str(r.closure),
      lot: str(r.lot),
      bottledBy: str(r.bottledBy),
      serveAt: str(r.serveAt),
      decant: str(r.decant),
      backLabel: str(r.backLabel),
    },
  }
}

const shelfSchema = Schema.object({
  properties: {
    wines: Schema.array({
      description: 'Every different wine whose label can be read, left to right. Leave out any you cannot read',
      items: Schema.object({
        properties: {
          ...wineFields,
          count: Schema.integer({ description: 'How many bottles of this same wine and vintage are in the photo' }),
        },
      }),
    }),
  },
})

export interface ShelfWine extends Omit<ScannedBottle, 'label'> {
  count: number
}

// Reads a photo of several bottles standing side by side: one AI request for all of them.
export async function scanShelf(photo: string): Promise<ShelfWine[]> {
  const r: { wines: Read[] } = await generateJson(
    SYSTEM,
    shelfSchema,
    'This photo shows several wine bottles with their front labels facing the camera. List each different wine you can read.',
    [photo],
    (a) => Array.isArray(a.wines),
  )
  return r.wines.filter((w) => w.name || w.producer).map((w) => ({ ...toBottle(w), count: Math.max(1, w.count || 1) }))
}

// Puts what was read into a form without losing what the person typed: fields they
// filled in stay as they are, and something the reading could not find changes nothing.
export function mergeRead<T extends object>(current: T, read: Partial<T>, typed: ReadonlySet<PropertyKey>): T {
  const found = Object.entries(read).filter(([key, value]) => !typed.has(key) && value !== '' && value !== null && value !== undefined)
  return { ...current, ...Object.fromEntries(found) }
}
