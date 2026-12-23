import { useState } from 'react'
import { Check } from 'lucide-react'
import type { Bottle, Profile, Tasting } from '../types'
import { MIN_RATED, clarity, hitRate, preferences, shouldRefresh } from '../lib/clarity'
import type { ClarityLine, Preference } from '../lib/clarity'
import type { RatedWine } from '../lib/taste'
import { aiEnabled, aiMessage } from '../lib/ai'
import { nextToTry } from '../lib/nextToTry'
import { t } from '../lib/i18n'
import { Button, SectionTitle } from './ui'
import { VivinoLink } from './VivinoLink'

const lineText = (line: ClarityLine) => {
  const l = { ...line, have: Math.min(line.have, line.need) }
  return (
  l.label === 'Wines rated'
    ? t('{have} of {need} wines rated', { have: l.have, need: l.need })
    : l.label === 'Liked and disliked'
      ? t('{liked} of 5 liked and {disliked} of 3 disliked', { liked: Math.min(l.split![0], 5), disliked: Math.min(l.split![1], 3) })
      : l.label === 'With tags or a note'
        ? t('{have} of {need} with tags or a note', { have: l.have, need: l.need })
        : t('{have} of {need} grapes or regions rated twice', { have: l.have, need: l.need })
  )
}

// What the app knows about a palate, and what it still needs, by fixed rules.
export function Clarity({ rated }: { rated: RatedWine[] }) {
  const { lines, clear } = clarity(rated)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{t(clear ? 'Clear enough to advise from' : 'To be clear enough to advise from')}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {lines.map((l) => (
          <li key={l.label} className={l.done ? 'flex items-center gap-2' : 'flex items-center gap-2 text-muted-foreground'}>
            <Check className={l.done ? 'size-4 text-primary' : 'size-4 opacity-20'} aria-hidden="true" />
            <span>{lineText(l)}</span>
            <span className="sr-only">{t(l.done ? 'done' : 'not yet')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PreferenceList({ title, items, count }: { title: string; items: Preference[]; count: (p: Preference) => number }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{title}</p>
      {items.length ? (
        <ul className="flex flex-col gap-0.5 text-sm">
          {items.map((p) => (
            <li key={p.kind + p.name}>
              {p.kind === 'region' ? t(p.name) : p.name}{' '}
              <span className="text-muted-foreground">· {t('{n} of {of}', { n: count(p), of: p.of })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('Not enough yet')}</p>
      )}
    </div>
  )
}

export function Preferences({ rated }: { rated: RatedWine[] }) {
  const { likes, avoids } = preferences(rated)
  if (!likes.length && !avoids.length) return null
  return (
    <div className="grid grid-cols-2 gap-4">
      <PreferenceList title={t('You like')} items={likes} count={(p) => p.liked} />
      <PreferenceList title={t('You avoid')} items={avoids} count={(p) => p.disliked} />
    </div>
  )
}

export function HitRateLine({ profile, bottles, journal }: { profile: Profile; bottles: Bottle[]; journal: Tasting[] }) {
  const { matched, liked } = hitRate(profile.picks ?? [], bottles, journal)
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{t("Sommelier's first choices you liked")}: </span>
      {matched >= 3 ? t('{liked} of {matched}', { liked, matched }) : t('Not enough yet')}
    </p>
  )
}

export function NextToTry({
  rated,
  bottles,
  journal,
  profile,
  onSaveProfile,
  onSaveToBuy,
}: {
  rated: RatedWine[]
  bottles: Bottle[]
  journal: Tasting[]
  profile: Profile
  onSaveProfile: (profile: Profile) => void
  onSaveToBuy?: (wine: string) => void
}) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string[]>([])
  const tips = profile.nextToTry?.tips ?? []
  const missing = MIN_RATED - rated.length

  const ask = async () => {
    setAsking(true)
    setError(null)
    try {
      const next = await nextToTry(rated, bottles, journal, profile)
      onSaveProfile({ ...profile, nextToTry: { date: new Date().toISOString(), tips: next } })
    } catch (e) {
      setError(aiMessage(e))
    } finally {
      setAsking(false)
    }
  }

  return (
    <section aria-label={t('Next to try')} className="flex flex-col gap-3">
      <SectionTitle>{t('Next to try')}</SectionTitle>
      {missing > 0 ? (
        <p className="text-sm text-muted-foreground">{t('Rate {n} more wines and the sommelier suggests what to explore next.', { n: missing })}</p>
      ) : (
        <>
          {tips.length > 0 && (
            <ol className="flex flex-col divide-y border-y">
              {tips.map((tip) => (
                <li key={tip.style} className="flex flex-col gap-1 py-3">
                  {tip.stretch && <span className="text-[10px] uppercase tracking-[0.2em] text-primary">{t('A stretch')}</span>}
                  <span className="sb-title text-[15px]">{tip.style}</span>
                  {tip.wine ? (
                    <span className="text-sm">
                      {tip.producer} {tip.wine}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">{tip.producers}</span>
                  )}
                  <p className="text-sm text-muted-foreground">{tip.reason}</p>
                  {tip.wine && <VivinoLink wine={{ producer: tip.producer, name: tip.wine }} />}
                  {onSaveToBuy && (
                    <button
                      type="button"
                      disabled={saved.includes(tip.style)}
                      onClick={() => {
                        onSaveToBuy(tip.wine ? `${tip.producer} ${tip.wine}` : `${tip.style} · ${tip.producers}`)
                        setSaved((all) => [...all, tip.style])
                      }}
                      className="self-start text-xs text-primary disabled:text-muted-foreground"
                    >
                      {t(saved.includes(tip.style) ? 'Saved to To buy' : 'Save to To buy')}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
          {aiEnabled && (tips.length === 0 || shouldRefresh(profile)) && (
            <Button variant="outline" className="self-start" onClick={() => void ask()} disabled={asking}>
              {t(asking ? 'Thinking…' : tips.length ? 'Suggest new ones' : 'Suggest what to try next')}
            </Button>
          )}
          {tips.length > 0 && !shouldRefresh(profile) && (
            <p className="text-xs text-muted-foreground">{t('New suggestions once a week.')}</p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
