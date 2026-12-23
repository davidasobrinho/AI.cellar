import type { Bottle, NextTip, Profile, SommelierPick, Tasting } from '../types'
import { starsOf } from './taste'
import type { RatedWine } from './taste'

// How clear a person's palate is, what they like and avoid by grape and region, and
// how often the sommelier's first choice turned out to be liked. All by fixed rules.

export interface ClarityLine {
  label: 'Wines rated' | 'Liked and disliked' | 'With tags or a note' | 'Grapes or regions rated twice'
  have: number
  need: number
  // For "Liked and disliked": the two counts, liked first.
  split?: [number, number]
  done: boolean
}

export const NEED = { rated: 15, liked: 5, disliked: 3, said: 8, groups: 3 }

export function clarity(rated: RatedWine[]): { lines: ClarityLine[]; clear: boolean } {
  const liked = rated.filter((r) => r.stars >= 4).length
  const disliked = rated.filter((r) => r.stars <= 2).length
  const said = rated.filter((r) => r.tags.length > 0 || r.note.trim() !== '').length
  const groups = [...groupsOf(rated, 'grape').values(), ...groupsOf(rated, 'region').values()].filter((g) => g.of >= 2).length
  const lines: ClarityLine[] = [
    { label: 'Wines rated', have: rated.length, need: NEED.rated, done: rated.length >= NEED.rated },
    {
      label: 'Liked and disliked',
      have: Math.min(liked, NEED.liked) + Math.min(disliked, NEED.disliked),
      need: NEED.liked + NEED.disliked,
      split: [liked, disliked],
      done: liked >= NEED.liked && disliked >= NEED.disliked,
    },
    { label: 'With tags or a note', have: said, need: NEED.said, done: said >= NEED.said },
    { label: 'Grapes or regions rated twice', have: groups, need: NEED.groups, done: groups >= NEED.groups },
  ]
  return { lines, clear: lines.every((l) => l.done) }
}

export interface Preference {
  name: string
  kind: 'grape' | 'region'
  // How many of its wines were liked (4 or 5 stars), disliked (1 or 2), and rated.
  liked: number
  disliked: number
  of: number
}

// Grapes are matched without case or accents: "Touriga nacional" and "Touriga Nacional" are one.
const keyOf = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export const grapesOf = (grapes: string) =>
  grapes
    .split(/[,;/]|\be\b|\band\b/)
    .map((g) => g.trim())
    .filter(Boolean)

function groupsOf(rated: RatedWine[], kind: 'grape' | 'region'): Map<string, Preference> {
  const groups = new Map<string, Preference>()
  for (const r of rated) {
    const names = kind === 'grape' ? grapesOf(r.grapes) : r.region && r.region !== 'Outside Portugal' ? [r.region] : []
    for (const name of new Set(names)) {
      const key = keyOf(name)
      const g = groups.get(key) ?? { name, kind, liked: 0, disliked: 0, of: 0 }
      g.of += 1
      if (r.stars >= 4) g.liked += 1
      if (r.stars <= 2) g.disliked += 1
      groups.set(key, g)
    }
  }
  return groups
}

// Up to five grapes or regions each way, with at least two ratings, by the share liked or disliked.
export function preferences(rated: RatedWine[]): { likes: Preference[]; avoids: Preference[] } {
  const all = [...groupsOf(rated, 'grape').values(), ...groupsOf(rated, 'region').values()].filter((g) => g.of >= 2)
  const rank = (count: (g: Preference) => number) =>
    all
      .filter((g) => count(g) > 0 && count(g) * 2 >= g.of)
      .sort((a, b) => count(b) / b.of - count(a) / a.of || count(b) - count(a) || a.name.localeCompare(b.name))
      .slice(0, 5)
  return { likes: rank((g) => g.liked), avoids: rank((g) => g.disliked) }
}

export function preferencesInWords(p: { likes: Preference[]; avoids: Preference[] }): string[] {
  const line = (g: Preference, n: number) => `${g.name} (${g.kind}): ${n} of ${g.of}`
  return [
    p.likes.length ? `Grapes and regions I like: ${p.likes.map((g) => line(g, g.liked)).join('; ')}` : '',
    p.avoids.length ? `Grapes and regions I tend to dislike: ${p.avoids.map((g) => line(g, g.disliked)).join('; ')}` : '',
  ].filter(Boolean)
}

export interface HitRate {
  // The latest picks, up to ten, that were later rated, and how many of those were liked.
  matched: number
  liked: number
}

// A pick counts once its wine is rated after it was suggested: the cellar bottle it named,
// opened and rated, or the wine to buy saved from it and rated in the journal.
export function hitRate(picks: SommelierPick[], bottles: Bottle[], journal: Tasting[]): HitRate {
  const outcomes: boolean[] = []
  for (const pick of [...picks].sort((a, b) => b.date.localeCompare(a.date))) {
    let stars: number | null = null
    if (pick.bottleId) {
      const bottle = bottles.find((b) => b.id === pick.bottleId)
      const later = (bottle?.openings ?? [])
        .filter((o) => o.date >= pick.date && starsOf(o) !== null)
        .sort((a, b) => a.date.localeCompare(b.date))[0]
      stars = later ? starsOf(later) : null
    } else {
      const entry = journal.find((e) => e.pick === pick.date && starsOf(e) !== null)
      stars = entry ? starsOf(entry) : null
    }
    if (stars !== null) outcomes.push(stars >= 4)
    if (outcomes.length === 10) break
  }
  return { matched: outcomes.length, liked: outcomes.filter(Boolean).length }
}

// For Next to try: from how many ratings it is offered, and how often it may be asked again.
export const MIN_RATED = 8
export const REFRESH_DAYS = 7

export function shouldRefresh(profile: Profile, now = new Date()): boolean {
  const last = profile.nextToTry?.date
  return !last || now.getTime() - new Date(last).getTime() > REFRESH_DAYS * 24 * 3600 * 1000
}

// Code checks on an answer: three tips, one stretch, each with a reason and one named wine,
// and none naming a wine rated 1 or 2 stars.
export function usableTips(tips: NextTip[], rated: RatedWine[]): boolean {
  if (!Array.isArray(tips) || tips.length !== 3) return false
  if (tips.filter((t) => t.stretch).length !== 1) return false
  if (tips.some((t) => !t.style?.trim() || !t.reason?.trim() || !t.producer?.trim() || !t.wine?.trim())) return false
  const disliked = rated
    .filter((r) => r.stars <= 2)
    .map((r) => r.wine.toLowerCase().trim())
    .filter((w) => w.length > 3)
  return !tips.some((t) => disliked.some((w) => `${t.style} ${t.producer} ${t.wine}`.toLowerCase().includes(w)))
}

