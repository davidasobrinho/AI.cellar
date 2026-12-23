export const WINE_TYPES = [
  'Red',
  'White',
  'Rosé',
  'Sparkling',
  'Vintage Port',
  'LBV Port',
  'Tawny or other Port',
  'Madeira',
  'Moscatel',
  'Other',
] as const
export type WineType = (typeof WINE_TYPES)[number]

export const REGIONS = [
  'Vinho Verde',
  'Trás-os-Montes',
  'Douro',
  'Távora-Varosa',
  'Bairrada',
  'Dão',
  'Beira Interior',
  'Lisboa',
  'Tejo',
  'Península de Setúbal',
  'Alentejo',
  'Algarve',
  'Madeira',
  'Açores',
  'Outside Portugal',
] as const
export type Region = (typeof REGIONS)[number]

export const TIERS = ['Everyday', 'Reserva', 'Grande Reserva or top'] as const
export type Tier = (typeof TIERS)[number]

export const RATINGS = ['Liked', 'OK', 'Disliked'] as const
export type Rating = (typeof RATINGS)[number]

// Quick words for why a wine did or did not please.
export const TASTE_TAGS = [
  'Fresh',
  'Elegant',
  'Fruity',
  'Smooth',
  'Complex',
  'Powerful',
  'Too heavy',
  'Too tannic',
  'Too oaky',
  'Too acidic',
  'Too sweet',
  'Thin',
] as const

// Ratings are 1 to 5 stars. Early entries used Liked / OK / Disliked instead,
// read as 4, 3 and 2 stars.
export interface Rated {
  stars?: number | null
  rating?: Rating | null
}

// How a bottle's age felt when it was opened. It moves the window of the bottles left.
export type AgeVerdict = 'Too young' | 'Just right' | 'Past its best'
export const AGE_VERDICTS: AgeVerdict[] = ['Too young', 'Just right', 'Past its best']

export interface Opening extends Rated {
  date: string
  note: string
  tags?: string[]
  age?: AgeVerdict | null
}

// How a wine is built, each scale from 1 (low) to 5 (high).
export interface Structure {
  body: number
  tannin: number
  acidity: number
  oak: number
  // From lean and savoury to ripe and fruit-forward.
  fruit: number
  // From young to fully aged.
  age: number
}

// A wine tried anywhere, kept in the journal whether or not it is in a cellar.
export interface Tasting extends Rated {
  id: string
  date: string
  wine: string
  type: WineType
  region: Region
  tags: string[]
  note: string
  // Added with the journal, so early entries do not have these.
  // The company behind the wine, such as Symington or Sogrape. Not part of its name.
  producer?: string
  vintage?: number | null
  price?: number | null
  // Where it was drunk or bought: a restaurant, a friend's, a shop.
  place?: string
  wantToBuy?: boolean
  // Comma-separated grape varieties, when known.
  grapes?: string
  // The date of the sommelier's pick this was saved from, to count whether it was liked.
  pick?: string
  structure?: Structure | null
  // What it costs today, from Garrafeira Nacional or Vivino, with where it was found.
  marketPrice?: { value: number; source: string; url: string; checkedAt: string } | null
}

// One person's taste. It belongs to the account, not to a cellar, and only
// that person can read it.
export interface Profile {
  // In the person's own words, including firm rules such as "no sweet wines".
  about: string
  // Journal entries from before the journal existed. Moved to the journal on load.
  tastings: Tasting[]
  // The name in the header, such as "CAVE MARIA".
  title?: string
  // What a good deal looks like, for the list of wines to buy and a future buying agent.
  buying?: BuyingRules
  // What the person said about the sommelier's answers, newest first.
  feedback?: SommelierFeedback[]
  // The sommelier's first choice in each answer, newest first, to measure how often it was right.
  picks?: SommelierPick[]
  // The last "Next to try" suggestions, kept so they are not asked for again every visit.
  nextToTry?: { date: string; tips: NextTip[] }
}

export interface BuyingRules {
  // Euros a month for buying wine. Null when not set.
  monthlyBudget: number | null
  // In the person's own words: what a good deal is, what the cellar needs.
  rules: string
}

export interface SommelierPick {
  date: string
  wine: string
  // The cellar bottle it named, or empty when it was a wine to buy or order.
  bottleId: string
}

// A wine style to try, from what the person likes.
export interface NextTip {
  style: string
  // One real wine in that style, so it can be found in a shop and on Vivino.
  producer?: string
  wine?: string
  // Suggestions from before 2026-12-23 named one or two producers instead.
  producers?: string
  // The evidence, in the person's own ratings.
  reason: string
  // Further from what they usually like.
  stretch: boolean
}

export interface SommelierFeedback {
  date: string
  // The question as asked: where, what food, what occasion.
  question: string
  // The wine the sommelier put first.
  topPick: string
  helpful: boolean
  note: string
}

// One person's wine journal. Readable by the friends listed in it.
export interface Journal {
  entries: Tasting[]
  // Emails of the people allowed to read it.
  friends: string[]
}

// Calendar years.
export interface DrinkWindow {
  drinkFrom: number
  peakFrom: number
  peakTo: number
  drinkUntil: number
}

// What the front and back labels say, plus serving advice. Empty string when unknown.
export interface LabelDetails {
  designation: string
  classification: string
  subRegion: string
  alcohol: number | null
  volume: string
  ageing: string
  closure: string
  lot: string
  bottledBy: string
  serveAt: string
  decant: string
  backLabel: string
}

export interface Bottle {
  id: string
  cellarId: string
  producer: string
  name: string
  vintage: number | null
  type: WineType
  region: Region
  tier: Tier
  quantity: number
  // Euros per bottle. priceToday is the benchmark price, pricePaid what it cost.
  priceToday: number | null
  pricePaid: number | null
  location: string
  notes: string
  openings: Opening[]
  // A rating given while no bottle was marked as opened. It counts for the palate, and the
  // next bottle opened takes it over.
  opinion?: Opening | null
  addedAt: string
  // Added later, so bottles saved before them do not have these three.
  grapes?: string
  // A window set for this wine, by the label reading or by hand. Without it,
  // the window is estimated from the style.
  window?: DrinkWindow | null
  // Where that window came from. Windows saved before this field count as read from the label.
  windowSource?: 'label' | 'hand'
  label?: LabelDetails | null
  // Set for this wine by a label reading. Without it, estimated from the style.
  structure?: Structure | null
  // A small photo of the label, as a JPEG data URL, kept with the bottle itself.
  thumb?: string | null
  // Kept on purpose (a gift, an occasion, an investment): never suggested for drinking.
  hold?: boolean
}

// How a cellar is kept. Warmer storage ages wine faster, so windows close earlier.
export type Storage = 'Cool and steady' | 'Room temperature' | 'Warm or changing'
export const STORAGES: Storage[] = ['Cool and steady', 'Room temperature', 'Warm or changing']

export interface Cellar {
  id: string
  name: string
  // Absent means cool and steady.
  storage?: Storage
  // Emails of the people who can change the cellar. Absent when it is kept in the browser.
  members?: string[]
  // The one member who shares it, removes people and deletes it. Cellars made before
  // owners existed are owned by their first member.
  owner?: string
  // Emails of the people who can only look at it.
  viewers?: string[]
}

export interface CellarData {
  cellars: Cellar[]
  bottles: Bottle[]
}
