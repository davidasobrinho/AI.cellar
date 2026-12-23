import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ratedWines, tasteText } from '../../src/lib/taste'
import { MIN_RATED } from '../../src/lib/clarity'
import { PALATES, journalOf } from './palates'

// Every sample palate is big enough to ask for "Next to try". With EVAL_OUT set,
// also writes the exact prompts the app would send, for the paid run.
describe('Next to try eval palates', () => {
  it('each has enough ratings and gives a prompt', () => {
    const out = PALATES.map((p) => {
      const journal = journalOf(p)
      expect(ratedWines([], journal).length).toBeGreaterThanOrEqual(MIN_RATED)
      const taste = tasteText([], journal, { about: p.about, tastings: [] })
      return { id: p.id, rated: ratedWines([], journal), taste }
    })
    if (process.env.EVAL_OUT) writeFileSync(process.env.EVAL_OUT, JSON.stringify(out, null, 1))
  })
})
