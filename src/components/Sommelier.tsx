import { useId, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ArrowUpRight, Camera, Loader2, Mic, MicOff, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { aiEnabled, resizeToDataUrl } from '../lib/ai'
import { askSommelier } from '../lib/sommelier'
import { speechAvailable, useSpeech } from '../lib/speech'
import type { Advice, Place } from '../lib/sommelier'
import type { Bottle, Profile, SommelierFeedback, Tasting } from '../types'
import { Button, Field, SectionTitle, cn } from './ui'
import { t } from '../lib/i18n'

const PLACES: { id: Place; label: string; hint: string }[] = [
  { id: 'home', label: t('At home'), hint: t('Pick a bottle from my cellar') },
  { id: 'restaurant', label: t('At a restaurant'), hint: t('Read the wine list for me') },
  { id: 'shop', label: t('Buying'), hint: t('Tell me what to look for') },
]

const MAX_PAGES = 3

interface Props {
  // Bottles that can be opened: the selected cellar.
  bottles: Bottle[]
  // Every bottle the person can see, for the ratings behind their taste.
  rated: Bottle[]
  journal: Tasting[]
  profile: Profile
  // A link shared to the app from another app, such as the menu page a QR code opened.
  sharedLink?: string
  onSelect: (bottle: Bottle) => void
  // Keep a recommended wine on the list to buy.
  onSaveToBuy: (wine: string, price: string) => void
  // Whether an answer helped, so the sommelier learns from it.
  onFeedback: (feedback: SommelierFeedback) => void
}

export function Sommelier({ bottles, rated, journal, profile, sharedLink, onSelect, onSaveToBuy, onFeedback }: Props) {
  const [saved, setSaved] = useState<string[]>([])
  const [helped, setHelped] = useState<boolean | null>(null)
  const [feedbackNote, setFeedbackNote] = useState('')
  const [place, setPlace] = useState<Place>(sharedLink ? 'restaurant' : 'home')
  const [link, setLink] = useState(sharedLink ?? '')
  const [listText, setListText] = useState('')
  // Everything about the moment in one line, typed or spoken: food, occasion, budget.
  const [context, setContext] = useState('')
  const speech = useSpeech((said) => setContext((c) => (c ? `${c} ${said}` : said)))
  const [photos, setPhotos] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [error, setError] = useState<string | null>(null)
  const photoId = useId()

  const addPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PAGES - photos.length)
    e.target.value = ''
    try {
      const urls = await Promise.all(files.map(resizeToDataUrl))
      setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PAGES))
      setError(null)
    } catch {
      setError(t('That file could not be opened as an image.'))
    }
  }

  const ask = async (e: FormEvent) => {
    e.preventDefault()
    setAsking(true)
    setError(null)
    setAdvice(null)
    setSaved([])
    setHelped(null)
    setFeedbackNote('')
    try {
      setAdvice(await askSommelier({ place, food: context, occasion: '', budget: '', photos, link, listText }, bottles, rated, journal, profile))
    } catch (err) {
      setError(t('The sommelier could not answer. {why}', { why: err instanceof Error ? err.message : '' }))
    } finally {
      setAsking(false)
    }
  }

  const missing =
    place === 'restaurant'
      ? photos.length === 0 && !link.trim() && !listText.trim()
      : place === 'home' && !bottles.some((b) => b.quantity > 0)

  return (
    <section aria-labelledby="sommelier" className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex flex-col gap-0.5">
        <h1 id="sommelier" className="sb-title text-2xl">
          {t('AI Sommelier')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('What to open, what to order, what to buy. For this meal and this moment.')}</p>
      </div>

      {!aiEnabled && (
        <p className="border-l-2 border-primary bg-muted/70 p-4 text-sm text-muted-foreground">
          {t('The sommelier is not switched on here. It needs the Firebase project.')}
        </p>
      )}

      <form onSubmit={ask} className="flex flex-col gap-6">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('Where are you?')}>
          {PLACES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={place === p.id}
              onClick={() => {
                setPlace(p.id)
                setAdvice(null)
              }}
              className={cn(
                'flex h-11 items-center justify-center whitespace-nowrap rounded-full border px-1 text-[13px] transition-colors',
                place === p.id ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <textarea
            rows={2}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder={t(
              place === 'home'
                ? 'What are you eating, and for what occasion? Say it or type it.'
                : place === 'restaurant'
                  ? 'What are you eating, the occasion, and your budget per bottle.'
                  : 'What it is for, the food, and your budget per bottle.',
            )}
            className="w-full rounded-md border border-input bg-transparent p-3 pr-14 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground"
          />
          {speechAvailable && (
            <button
              type="button"
              onClick={speech.toggle}
              className={cn(
                'absolute right-2 top-2 flex size-10 items-center justify-center rounded-full border transition-colors',
                speech.listening ? 'animate-pulse border-destructive bg-destructive/10 text-destructive' : 'hover:border-foreground/40',
              )}
            >
              {speech.listening ? <MicOff className="size-4" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
              <span className="sr-only">{t(speech.listening ? 'Stop listening' : 'Speak')}</span>
            </button>
          )}
        </div>

        {place === 'restaurant' && (
          <div className="flex flex-col gap-4 rounded-md border p-4">
            <SectionTitle>{t('The wine list')}</SectionTitle>
            <div className="flex flex-wrap gap-3">
              {photos.map((src, i) => (
                <div key={src.slice(-24)} className="relative size-[72px] overflow-hidden rounded-md bg-muted">
                  <img src={src} alt={t('Wine list page {n}', { n: i + 1 })} className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                    className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-background/90"
                  >
                    <X className="size-3" aria-hidden="true" />
                    <span className="sr-only">{t('Remove photo')}</span>
                  </button>
                </div>
              ))}
              {photos.length < MAX_PAGES && (
                <label
                  htmlFor={photoId}
                  className="flex size-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
                >
                  <Camera className="size-5" aria-hidden="true" />
                  <span className="text-[10px]">{t('Photo')}</span>
                  <input id={photoId} type="file" accept="image/*" capture="environment" onChange={addPhotos} className="sr-only" />
                </label>
              )}
            </div>
            <Field
              label={t('Or the link the QR code opened')}
              type="url"
              placeholder="https://"
              value={link}
              onChange={setLink}
            />
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-muted-foreground underline underline-offset-4">{t('Or paste the list')}</summary>
              <textarea
                rows={3}
                value={listText}
                onChange={(e) => setListText(e.target.value)}
                placeholder={t('Select the wine section of the menu page, copy, and paste it here')}
                className="mt-2 w-full rounded-md border border-input bg-transparent p-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:border-foreground"
              />
            </details>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          {t('The date, the time of day and the season are taken into account. So is your palate.')}
          {place === 'home' && !bottles.some((b) => b.quantity > 0) && t(' Your cellar is empty, so there is nothing to pick from yet.')}
        </p>

        <Button type="submit" className="h-11 tracking-wide" disabled={!aiEnabled || asking || missing}>
          {asking && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t(asking ? 'Thinking…' : 'Ask the sommelier')}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

      {advice && (
        <div className="flex flex-col gap-5 border-t pt-8">
          <p className="text-lg leading-snug text-pretty">{advice.summary}</p>
          <ol className="flex flex-col divide-y border-y">
            {advice.picks.map((pick, i) => {
              const bottle = bottles.find((b) => b.id === pick.bottleId)
              return (
                <li key={`${pick.wine}-${i}`} className="flex flex-col gap-2 py-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      {t(i === 0 ? 'Top pick' : 'Alternative')}
                    </span>
                    {pick.price && <span className="text-sm tabular-nums">{pick.price}</span>}
                  </div>
                  <span className="sb-title text-[15px]">{pick.wine}</span>
                  <p className="text-sm">{pick.why}</p>
                  {pick.serving && <p className="text-xs text-muted-foreground">{pick.serving}</p>}
                  {bottle ? (
                    <button
                      type="button"
                      onClick={() => onSelect(bottle)}
                      className="flex items-center gap-1 self-start text-xs text-primary underline underline-offset-4"
                    >
                      {t('Open its sheet')}
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={saved.includes(pick.wine)}
                      onClick={() => {
                        onSaveToBuy(pick.wine, pick.price)
                        setSaved((all) => [...all, pick.wine])
                      }}
                      className="self-start text-xs text-primary underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline"
                    >
                      {t(saved.includes(pick.wine) ? 'Saved to To buy' : 'Save to To buy')}
                    </button>
                  )}
                </li>
              )
            })}
          </ol>
          <p className="border-l-2 border-primary bg-muted/70 p-3 text-sm">
            <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t('Based on your taste')}</span>
            <br />
            {advice.basedOn || t('Nothing personal yet, so this is general advice. Rate some wines in My palate to change that.')}
          </p>
          {advice.caution && <p className="border border-dashed p-3 text-sm text-muted-foreground">{advice.caution}</p>}
          <div className="flex flex-col gap-3 border-t pt-5">
            <SectionTitle>{t('Did this help?')}</SectionTitle>
            {helped === null ? (
              <>
                <Field label={t('Anything to add (optional)')} value={feedbackNote} onChange={setFeedbackNote} />
                <div className="flex gap-2">
                  {[true, false].map((yes) => (
                    <Button
                      key={String(yes)}
                      variant="outline"
                      onClick={() => {
                        onFeedback({
                          date: new Date().toISOString(),
                          question: [PLACES.find((p) => p.id === place)?.label, context].filter(Boolean).join(' · '),
                          topPick: advice.picks[0]?.wine ?? '',
                          helpful: yes,
                          note: feedbackNote.trim(),
                        })
                        setHelped(yes)
                      }}
                    >
                      {yes ? <ThumbsUp aria-hidden="true" /> : <ThumbsDown aria-hidden="true" />}
                      {t(yes ? 'Yes' : 'No')}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t('Thanks. It is saved in My palate and shapes the next answers.')}</p>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('Advice from an AI model. It can be wrong, so trust your own taste.')}</p>
        </div>
      )}
    </section>
  )
}
