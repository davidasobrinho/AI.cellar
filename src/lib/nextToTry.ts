import { Schema } from 'firebase/ai'
import type { NextTip, Profile } from '../types'
import { usableTips } from './clarity'
import { generateJson } from './ai'
import type { RatedWine } from './taste'
import { tasteText } from './taste'
import type { Bottle, Tasting } from '../types'
import { lang } from './i18n'

// Three Portuguese wine styles to try next, from what the person likes, one of them a
// stretch. The AI picks them; code checks every answer before it is shown.


const schema = Schema.object({
  properties: {
    tips: Schema.array({
      description: 'Exactly three suggestions, the stretch last',
      items: Schema.object({
        properties: {
          style: Schema.string({ description: 'A Portuguese style: grape or blend, region, and type, such as "Encruzado from the Dão, unoaked"' }),
          producers: Schema.string({ description: 'One or two Portuguese producers that make it well' }),
          reason: Schema.string({
            description: 'One sentence naming the evidence in my ratings, with counts, such as "you liked 4 of 5 Dão reds"',
          }),
          stretch: Schema.boolean({ description: 'True for the one suggestion further from what I usually like' }),
        },
      }),
    }),
  },
})

const SYSTEM = `You help one person explore Portuguese wine from what they already like.
Rules:
- Suggest exactly three Portuguese wine styles they have not rated yet: two close to what they like, and one stretch that is further away but has a reason to work for them.
- Every reason must name real evidence from their ratings or their own words, with counts where they exist. Never invent a rating.
- Never suggest a style, grape or producer they rated 1 or 2 stars, or that their own words rule out.
- Name only real Portuguese producers. No prices.`

export async function nextToTry(rated: RatedWine[], bottles: Bottle[], journal: Tasting[], profile: Profile): Promise<NextTip[]> {
  const prompt = [
    `My taste.\n${tasteText(bottles, journal, profile)}`,
    `Answer in ${lang === 'pt' ? 'European Portuguese' : 'English'}.`,
  ].join('\n\n')
  const answer = await generateJson<{ tips: NextTip[] }>(SYSTEM, schema, prompt, [], (a) => usableTips(a.tips, rated))
  // The stretch goes last, whatever order the answer used.
  return [...answer.tips].sort((a, b) => Number(a.stretch) - Number(b.stretch))
}
