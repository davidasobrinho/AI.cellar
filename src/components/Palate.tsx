import { useState } from 'react'
import { samplePalate } from '../lib/showcase'
import { palate } from '../lib/structure'
import type { RatedWine } from '../lib/taste'
import type { Bottle, Profile, Tasting } from '../types'
import { clarity } from '../lib/clarity'
import { Clarity, HitRateLine, NextToTry, Preferences } from './PalateClarity'
import { PalateGraph } from './PalateGraph'
import { SectionTitle } from './ui'
import { t } from '../lib/i18n'

const strength = (n: number) =>
  t(n === 0 ? 'Nothing to go on yet' : n < 5 ? 'A first sketch' : n < 15 ? 'Taking shape' : 'A solid picture')

// What the sommelier knows about a person's taste, at the top of their journal:
// the graph drawn from their ratings, and their own words. Both stay private.
export function PalateSummary({
  rated,
  profile,
  onSave,
  bottles = [],
  journal = [],
  onSaveToBuy,
}: {
  rated: RatedWine[]
  profile: Profile
  onSave: (profile: Profile) => void
  bottles?: Bottle[]
  journal?: Tasting[]
  onSaveToBuy?: (wine: string) => void
}) {
  const [about, setAbout] = useState(profile.about)
  const [example, setExample] = useState(false)
  const [editing, setEditing] = useState(false)
  const mine = palate(rated)

  return (
    <section aria-label={t('Your palate')} className="flex flex-col gap-4 border-y py-5">
      <div className="flex items-baseline justify-between gap-4">
        <SectionTitle>{t(example ? "Example: João's palate" : 'Your palate')}</SectionTitle>
        <span className="text-xs text-muted-foreground">{clarity(rated).clear ? t('Clear') : strength(rated.length)}</span>
      </div>

      {example ? (
        <>
          <PalateGraph shape={palate(samplePalate())} />

        </>
      ) : mine.liked || mine.disliked ? (
        <>
          <PalateGraph shape={mine} />

        </>
      ) : (
        <p className="border-l-2 border-primary bg-muted/70 p-4 text-sm text-muted-foreground">
          {t(
            rated.length
              ? 'The graph is drawn from wines you loved or did not like. Yours so far have 3 stars, right in the middle.'
              : 'Your palate graph appears here once you rate a wine.',
          )}
        </p>
      )}

      {!example && (
        <>
          <Preferences rated={rated} />
          <Clarity rated={rated} />
          <HitRateLine profile={profile} bottles={bottles} journal={journal} />
          <NextToTry rated={rated} bottles={bottles} journal={journal} profile={profile} onSaveProfile={onSave} onSaveToBuy={onSaveToBuy} />
        </>
      )}

      <div className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs">
        <button type="button" onClick={() => setExample(!example)} className="text-primary underline underline-offset-4">
          {t(example ? 'Back to mine' : 'See an example')}
        </button>
        <button type="button" onClick={() => setEditing(!editing)} className="text-primary underline underline-offset-4">
          {t(profile.about ? 'Your taste in your own words' : 'Describe your taste in your own words')}
        </button>
      </div>

      {editing && (
        <div className="flex flex-col gap-2">
          <textarea
            rows={4}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            onBlur={() => about !== profile.about && onSave({ ...profile, about })}
            placeholder={t('I like fresh, elegant reds. Not much oak. No sweet wines. Rarely above €30 a bottle.')}
            className="border border-input bg-transparent p-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:border-primary"
          />
          <p className="text-xs text-muted-foreground">
            {t('Saved when you leave the box. Private, even from friends. The sommelier treats firm rules here as firm.')}
          </p>
        </div>
      )}
    </section>
  )
}
