import type { Bottle, Opening, Profile, Rated, Rating, Structure, Tasting } from '../types'
import { palate, palateInWords, styleStructure } from './structure'
import { preferences, preferencesInWords } from './clarity'

// Everything a person has said about wines they drank: bottles opened from a
// cellar and wines in their journal, newest first.

const OLD_RATING: Record<Rating, number> = { Liked: 4, OK: 3, Disliked: 2 }

export function starsOf(r: Rated): number | null {
  return r.stars ?? (r.rating ? OLD_RATING[r.rating] : null)
}

// What a number of stars means for the palate.
export function feeling(stars: number): Rating {
  return stars >= 4 ? 'Liked' : stars === 3 ? 'OK' : 'Disliked'
}

// Bottles opened and not rated yet, newest first, so that they can be rated later.
export function toRate(bottles: Bottle[]): { bottle: Bottle; opening: Opening }[] {
  return bottles
    .flatMap((bottle) => bottle.openings.filter((o) => starsOf(o) === null).map((opening) => ({ bottle, opening })))
    .sort((a, b) => b.opening.date.localeCompare(a.opening.date))
}

const said = (o: Opening) => starsOf(o) !== null || Boolean(o.note) || Boolean(o.tags?.length)

// Opening and rating work in any order: a rating given first goes with the bottle opened next.
export function openBottle(bottle: Bottle, date: string): Bottle {
  const opening = { stars: null, rating: null, note: '', tags: [], ...bottle.opinion, date }
  return { ...bottle, quantity: bottle.quantity - 1, openings: [opening, ...bottle.openings], opinion: null }
}

// Puts the last bottle opened back, and keeps what was said about it.
export function undoOpening(bottle: Bottle): Bottle {
  const [last, ...openings] = bottle.openings
  const kept = last && said(last) ? { ...last, age: null } : null
  return { ...bottle, quantity: bottle.quantity + 1, openings, opinion: bottle.opinion ?? kept }
}

export function changeOpinion(bottle: Bottle, date: string, change: Partial<Opening>): Bottle {
  const opinion = { date, stars: null, rating: null, note: '', tags: [], ...bottle.opinion, ...change }
  return { ...bottle, opinion: said(opinion) ? opinion : null }
}

// The bottle with one of its openings changed, such as a rating given after the fact.
export function changeOpening(bottle: Bottle, date: string, change: Partial<Opening>): Bottle {
  return { ...bottle, openings: bottle.openings.map((o) => (o.date === date ? { ...o, ...change } : o)) }
}

export interface RatedWine {
  key: string
  date: string
  wine: string
  type: string
  region: string
  stars: number
  rating: Rating
  tags: string[]
  note: string
  grapes: string
  // The cellar bottle it came from, or null for a journal entry.
  bottleId: string | null
  wantToBuy: boolean
  structure: Structure
}

export function ratedWines(bottles: Bottle[], journal: Tasting[]): RatedWine[] {
  const opened = bottles.flatMap((b) =>
    [...(b.opinion ? [b.opinion] : []), ...b.openings].flatMap((o) => {
      const stars = starsOf(o)
      if (stars === null) return []
      return [
        {
          key: `${b.id}:${o.date}`,
          date: o.date,
          wine: [b.producer, b.name, b.vintage].filter(Boolean).join(' '),
          type: b.type,
          region: b.region,
          grapes: b.grapes ?? '',
          stars,
          rating: feeling(stars),
          tags: o.tags ?? [],
          note: o.note,
          bottleId: b.id,
          wantToBuy: false,
          structure: b.structure ?? styleStructure(b),
        },
      ]
    }),
  )
  const tried = journal.flatMap((t) => {
    const stars = starsOf(t)
    if (stars === null) return []
    return [
      {
        key: t.id,
        date: t.date,
        wine: [t.wine, t.vintage].filter(Boolean).join(' '),
        type: t.type,
        region: t.region,
        grapes: t.grapes ?? '',
        stars,
        rating: feeling(stars),
        tags: t.tags,
        note: t.note,
        bottleId: null,
        wantToBuy: Boolean(t.wantToBuy),
        structure: t.structure ?? styleStructure(t),
      },
    ]
  })
  return [...opened, ...tried].sort((a, b) => b.date.localeCompare(a.date))
}

// How many of each type were liked (4 or 5 stars), so answers can cite true counts.
export function byType(rated: RatedWine[]): string[] {
  const types = [...new Set(rated.map((r) => r.type))]
  const parts = types
    .map((type) => {
      const all = rated.filter((r) => r.type === type)
      return { type, all: all.length, liked: all.filter((r) => r.stars >= 4).length }
    })
    .filter((x) => x.all >= 2)
    .map((x) => `${x.type}: liked ${x.liked} of ${x.all}`)
  return parts.length ? [`By type: ${parts.join('; ')}`] : []
}

// The taste as text for the sommelier.
export function tasteText(bottles: Bottle[], journal: Tasting[], profile: Profile): string {
  const rated = ratedWines(bottles, journal)
  const lines = rated.map((r) => {
    const why = [...r.tags, r.note].filter(Boolean).join('; ')
    return `${r.stars}/5: ${r.wine} (${[r.type, r.region, r.grapes].filter(Boolean).join(', ')})${why ? `. ${why}` : ''}`
  })
  const wanted = journal.filter((t) => t.wantToBuy).map((t) => t.wine)
  const shape = [...palateInWords(palate(rated)), ...preferencesInWords(preferences(rated)), ...byType(rated)]
  const feedback = (profile.feedback ?? [])
    .slice(0, 10)
    .map((f) => `${f.helpful ? 'Helpful' : 'Not helpful'}: you suggested ${f.topPick || 'nothing'} for ${f.question}${f.note ? `. I said: "${f.note}"` : ''}`)
  return [
    profile.about ? `In my own words: ${profile.about}` : '',
    lines.length ? `Wines I rated, out of 5 stars (${lines.length}):\n${lines.join('\n')}` : 'I have not rated any wines yet.',
    wanted.length ? `Wines I want to buy: ${wanted.join('; ')}` : '',
    feedback.length ? `What I said about your earlier advice (newest first):\n${feedback.join('\n')}` : '',
    shape.length ? `What my ratings add up to:\n${shape.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}
