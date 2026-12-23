import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ArrowUp, ArrowUpRight, Camera, House, Mic, MicOff, ShoppingBag, Sparkles, ThumbsDown, ThumbsUp, UtensilsCrossed, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { aiEnabled, aiMessage, resizeToDataUrl } from '../lib/ai'
import { askSommelier } from '../lib/sommelier'
import { speechAvailable, useSpeech } from '../lib/speech'
import type { Advice, Place } from '../lib/sommelier'
import type { Bottle, Profile, SommelierFeedback, SommelierPick, Tasting } from '../types'
import { Button, WaitNote, cn } from './ui'
import { VivinoLink } from './VivinoLink'
import { t } from '../lib/i18n'

// The AI Sommelier as a conversation: pick a moment, say what is happening,
// and the answers stack up like a chat. The composer stays at the bottom.

const PLACES: { id: Place; label: string; hint: string; icon: LucideIcon; placeholder: string; thinking: string }[] = [
  {
    id: 'home',
    label: t('At home'),
    hint: t('Pick a bottle from my cellar'),
    icon: House,
    placeholder: t('What are you eating, and for what occasion?'),
    thinking: t('Looking through your cellar…'),
  },
  {
    id: 'restaurant',
    label: t('At a restaurant'),
    hint: t('Read the wine list for me'),
    icon: UtensilsCrossed,
    placeholder: t('Photo or link of the wine list, and what you are eating'),
    thinking: t('Reading the wine list…'),
  },
  {
    id: 'shop',
    label: t('Buying'),
    hint: t('Tell me what to look for'),
    icon: ShoppingBag,
    placeholder: t('What it is for, and your budget per bottle'),
    thinking: t('Thinking about what to buy…'),
  },
]

const MAX_PAGES = 3
const URL_RE = /https?:\/\/\S+/

interface Turn {
  id: number
  place: Place
  text: string
  photos: string[]
  // Neither set while the answer is on its way.
  advice: Advice | null
  error: string | null
  helped: boolean | null
  // When the answer came, which also identifies its first choice.
  answeredAt?: string
}

interface Props {
  // Another tab is showing.
  hidden?: boolean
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
  onSaveToBuy: (wine: string, price: string, pick?: string) => void
  // The first choice of each answer, to count later how often it was liked.
  onPick?: (pick: SommelierPick) => void
  // Whether an answer helped, so the sommelier learns from it.
  onFeedback: (feedback: SommelierFeedback) => void
}

export function Sommelier({ hidden, bottles, rated, journal, profile, sharedLink, onSelect, onSaveToBuy, onFeedback, onPick }: Props) {
  const [place, setPlace] = useState<Place>(sharedLink ? 'restaurant' : 'home')
  const [text, setText] = useState(sharedLink ?? '')
  const [photos, setPhotos] = useState<string[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [asking, setAsking] = useState(false)
  const [saved, setSaved] = useState<string[]>([])
  const [attachError, setAttachError] = useState<string | null>(null)
  const speech = useSpeech((said) => setText((c) => (c ? `${c} ${said}` : said)))
  const photoId = useId()
  const input = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const mode = PLACES.find((p) => p.id === place)!

  // Keep the newest message in view.
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns, asking])

  // The box grows with the text, up to five lines.
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }, [text])

  const choose = (p: Place) => {
    setPlace(p)
    input.current?.focus()
  }

  const addPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PAGES - photos.length)
    e.target.value = ''
    try {
      const urls = await Promise.all(files.map(resizeToDataUrl))
      setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PAGES))
      setAttachError(null)
    } catch (err) {
      setAttachError(aiMessage(err))
    }
  }

  const empty = place === 'home' && !bottles.some((b) => b.quantity > 0)
  const canSend = aiEnabled && !asking && !empty && (text.trim() !== '' || photos.length > 0)

  const send = (e?: FormEvent) => {
    e?.preventDefault()
    if (!canSend) return
    const turn: Turn = { id: (turns.at(-1)?.id ?? 0) + 1, place, text: text.trim(), photos, advice: null, error: null, helped: null }
    setTurns((all) => [...all, turn])
    setText('')
    setPhotos([])
    void ask(turn)
  }

  // Asks for an answer to a message. After a failure the same message, photos included, is asked again.
  const ask = async (turn: Turn) => {
    const said = turn.text
    const link = turn.place === 'restaurant' ? (said.match(URL_RE)?.[0] ?? '') : ''
    const words = link ? said.replace(link, '').trim() : said
    // A long paste at a restaurant is the wine list itself.
    const listText = turn.place === 'restaurant' && words.length > 280 ? words : ''
    // The previous answer, so a follow-up like "something cheaper" makes sense.
    const last = [...turns].reverse().find((x) => x.id < turn.id && x.place === turn.place && x.advice)
    const earlier = last
      ? `Earlier I asked: "${last.text}". You suggested ${last.advice!.picks.map((p) => p.wine).join(', ') || 'nothing'}. Now: `
      : ''
    const update = (change: Partial<Turn>) => setTurns((all) => all.map((x) => (x.id === turn.id ? { ...x, ...change } : x)))
    update({ error: null })
    setAsking(true)
    try {
      const advice = await askSommelier(
        { place: turn.place, food: earlier + (listText ? '' : words), occasion: '', budget: '', photos: turn.photos, link, listText },
        bottles,
        rated,
        journal,
        profile,
      )
      const answeredAt = new Date().toISOString()
      update({ advice, answeredAt })
      const top = advice.picks[0]
      if (top?.wine) onPick?.({ date: answeredAt, wine: top.wine, bottleId: top.bottleId ?? '' })
    } catch (err) {
      update({ error: aiMessage(err) })
    } finally {
      setAsking(false)
    }
  }

  const rate = (turn: Turn, yes: boolean, note = '') => {
    onFeedback({
      date: new Date().toISOString(),
      question: [PLACES.find((p) => p.id === turn.place)?.label, turn.text].filter(Boolean).join(' · '),
      topPick: turn.advice?.picks[0]?.wine ?? '',
      helpful: yes,
      note,
    })
    setTurns((all) => all.map((x) => (x.id === turn.id ? { ...x, helped: yes } : x)))
  }

  return (
    <section aria-labelledby="sommelier" hidden={hidden} className={cn('mx-auto flex w-full max-w-2xl flex-col pb-44', hidden && 'hidden')}>
      <h1 id="sommelier" className="sr-only">
        {t('AI Sommelier')}
      </h1>

      {turns.length === 0 ? (
        <div className="flex flex-col gap-8 pt-6">
          <div className="flex flex-col gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <p className="font-serif text-[28px] leading-tight font-light text-balance">{t('What are we drinking?')}</p>
            <p className="text-sm text-muted-foreground">
              {t('I know your cellar and your palate, and I keep the day, the hour and the season in mind.')}
            </p>
          </div>
          <div className="flex flex-col gap-2" role="group" aria-label={t('Where are you?')}>
            {PLACES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={place === p.id}
                onClick={() => choose(p.id)}
                className={cn(
                  'flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors',
                  place === p.id ? 'border-foreground bg-muted/60' : 'border-border hover:border-foreground/40',
                )}
              >
                <p.icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <span className="flex flex-col">
                  <span className="text-[15px]">{p.label}</span>
                  <span className="text-xs text-muted-foreground">{p.hint}</span>
                </span>
              </button>
            ))}
          </div>
          {!aiEnabled && (
            <p className="text-sm text-muted-foreground">{t('The sommelier is not switched on here. It needs the Firebase project.')}</p>
          )}
        </div>
      ) : (
        <ol className="flex flex-col gap-8 pt-4">
          {turns.map((turn) => (
            <li key={turn.id} className="flex flex-col gap-4">
              <UserMessage turn={turn} />
              {turn.advice ? (
                <Answer
                  turn={turn}
                  advice={turn.advice}
                  bottles={bottles}
                  saved={saved}
                  onSelect={onSelect}
                  onSave={(wine, price) => {
                    onSaveToBuy(wine, price, wine === turn.advice?.picks[0]?.wine ? turn.answeredAt : undefined)
                    setSaved((all) => [...all, wine])
                  }}
                  onRate={(yes, note) => rate(turn, yes, note)}
                />
              ) : turn.error ? (
                <div className="flex flex-col items-start gap-3 pl-9">
                  <p role="alert" className="text-sm text-destructive">
                    {turn.error}
                  </p>
                  <Button variant="outline" className="rounded-full" disabled={asking} onClick={() => void ask(turn)}>
                    {t('Try again')}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <Avatar thinking />
                  <WaitNote>{PLACES.find((p) => p.id === turn.place)!.thinking}</WaitNote>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <div ref={end} />

      {/* The composer, above the bottom menu. */}
      <form
        onSubmit={send}
        className="fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 bg-gradient-to-t from-background via-background to-transparent px-4 pt-6"
      >
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {turns.length > 0 && (
            <div className="flex gap-1.5" role="group" aria-label={t('Where are you?')}>
              {PLACES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={place === p.id}
                  onClick={() => choose(p.id)}
                  className={cn(
                    'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors',
                    place === p.id ? 'border-foreground bg-foreground text-background' : 'border-foreground/20 bg-background text-muted-foreground',
                  )}
                >
                  <p.icon className="size-3.5" aria-hidden="true" />
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col rounded-3xl border bg-background shadow-[0_8px_30px_-12px_rgba(0,0,0,0.25)] focus-within:border-foreground/50">
            {photos.length > 0 && (
              <div className="flex gap-2 px-3 pt-3">
                {photos.map((src, i) => (
                  <div key={src.slice(-24)} className="relative size-14 overflow-hidden rounded-xl bg-muted">
                    <img src={src} alt={t('Wine list page {n}', { n: i + 1 })} className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                      className="absolute right-0.5 top-0.5 flex size-5 items-center justify-center rounded-full bg-background/90"
                    >
                      <X className="size-3" aria-hidden="true" />
                      <span className="sr-only">{t('Remove photo')}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              ref={input}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
                  e.preventDefault()
                  void send()
                }
              }}
              placeholder={empty ? t('Your cellar is empty, so there is nothing to pick from yet.') : mode.placeholder}
              className="resize-none bg-transparent px-4 pt-3.5 pb-1 text-[15px] outline-none placeholder:text-muted-foreground/70"
            />
            <div className="flex items-center gap-1 px-2 pb-2">
              {place !== 'home' && photos.length < MAX_PAGES && (
                <label
                  htmlFor={photoId}
                  className="flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Camera className="size-[18px]" aria-hidden="true" />
                  <span className="sr-only">{t('Photo')}</span>
                  <input id={photoId} type="file" accept="image/*" multiple onChange={addPhotos} className="sr-only" />
                </label>
              )}
              <span className="flex-1" />
              {speechAvailable && (
                <button
                  type="button"
                  onClick={speech.toggle}
                  className={cn(
                    'flex size-9 items-center justify-center rounded-full transition-colors',
                    speech.listening
                      ? 'animate-pulse bg-destructive/10 text-destructive'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {speech.listening ? <MicOff className="size-[18px]" aria-hidden="true" /> : <Mic className="size-[18px]" aria-hidden="true" />}
                  <span className="sr-only">{t(speech.listening ? 'Stop listening' : 'Speak')}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={!canSend}
                className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
              >
                <ArrowUp className="size-[18px]" aria-hidden="true" />
                <span className="sr-only">{t('Ask the sommelier')}</span>
              </button>
            </div>
          </div>
          {attachError && <p className="px-2 text-xs text-destructive">{attachError}</p>}
        </div>
      </form>
    </section>
  )
}

function Avatar({ thinking = false }: { thinking?: boolean }) {
  return (
    <span
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground',
        thinking && 'animate-pulse',
      )}
    >
      <Sparkles className="size-3.5" aria-hidden="true" />
    </span>
  )
}

function UserMessage({ turn }: { turn: Turn }) {
  const mode = PLACES.find((p) => p.id === turn.place)!
  return (
    <div className="flex flex-col items-end gap-1.5">
      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
        <mode.icon className="size-3" aria-hidden="true" />
        {mode.label}
      </span>
      {turn.photos.length > 0 && (
        <div className="flex gap-1.5">
          {turn.photos.map((src, i) => (
            <img key={i} src={src} alt="" className="size-16 rounded-xl object-cover" />
          ))}
        </div>
      )}
      {turn.text && (
        <p className="max-w-[85%] rounded-3xl rounded-br-md bg-muted px-4 py-2.5 text-[15px] break-words whitespace-pre-wrap">
          {turn.text.length > 400 ? `${turn.text.slice(0, 400)}…` : turn.text}
        </p>
      )}
    </div>
  )
}

function Answer({
  turn,
  advice,
  bottles,
  saved,
  onSelect,
  onSave,
  onRate,
}: {
  turn: Turn
  advice: Advice
  bottles: Bottle[]
  saved: string[]
  onSelect: (bottle: Bottle) => void
  onSave: (wine: string, price: string) => void
  onRate: (yes: boolean, note?: string) => void
}) {
  const [why, setWhy] = useState<string | null>(null)
  return (
    <div className="flex gap-3">
      <Avatar />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="text-[15px] leading-relaxed text-pretty">{advice.summary}</p>

        {advice.picks.map((pick, i) => {
          const bottle = bottles.find((b) => b.id === pick.bottleId)
          return (
            <div
              key={`${pick.wine}-${i}`}
              className={cn('flex flex-col gap-1.5 rounded-2xl border p-4', i === 0 && 'border-foreground/40 bg-muted/40')}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t(i === 0 ? 'Top pick' : 'Alternative')}</span>
                {pick.price && <span className="text-sm tabular-nums">{pick.price}</span>}
              </div>
              <span className="sb-title text-[15px]">{pick.wine}</span>
              <p className="text-sm text-muted-foreground">{pick.why}</p>
              {pick.serving && <p className="text-xs text-muted-foreground">{pick.serving}</p>}
              {bottle ? (
                <button type="button" onClick={() => onSelect(bottle)} className="mt-1 flex items-center gap-1 self-start text-xs text-primary">
                  {t('Open its sheet')}
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </button>
              ) : (
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <VivinoLink wine={{ name: pick.wine }} />
                  <button
                    type="button"
                    disabled={saved.includes(pick.wine)}
                    onClick={() => onSave(pick.wine, pick.price)}
                    className="self-start text-xs text-primary disabled:text-muted-foreground"
                  >
                    {t(saved.includes(pick.wine) ? 'Saved to To buy' : 'Save to To buy')}
                  </button>
                </div>
              )}
            </div>
          )
        })}

        {advice.basedOn && (
          <p className="text-xs text-muted-foreground">
            <span className="text-foreground">{t('Based on your taste')}:</span> {advice.basedOn}
          </p>
        )}
        {advice.caution && <p className="text-xs text-muted-foreground italic">{advice.caution}</p>}

        <div className="flex items-center gap-1 text-muted-foreground">
          {turn.helped === null && why === null ? (
            <>
              <button
                type="button"
                onClick={() => onRate(true)}
                className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-muted hover:text-foreground"
              >
                <ThumbsUp className="size-4" aria-hidden="true" />
                <span className="sr-only">{t('Yes')}</span>
              </button>
              <button
                type="button"
                onClick={() => setWhy('')}
                className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-muted hover:text-foreground"
              >
                <ThumbsDown className="size-4" aria-hidden="true" />
                <span className="sr-only">{t('No')}</span>
              </button>
              <span className="ml-1 text-[11px]">{t('Advice from an AI model. It can be wrong, so trust your own taste.')}</span>
            </>
          ) : turn.helped === null ? (
            <form
              className="flex w-full items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                onRate(false, why!.trim())
              }}
            >
              <input
                autoFocus
                value={why!}
                onChange={(e) => setWhy(e.target.value)}
                placeholder={t('What missed? (optional)')}
                className="h-9 flex-1 rounded-full border bg-transparent px-3 text-sm text-foreground outline-none focus:border-foreground/50"
              />
              <button type="submit" className="h-9 rounded-full bg-foreground px-3 text-xs text-background">
                {t('Send')}
              </button>
            </form>
          ) : (
            <span className="text-xs">{t('Thanks. It is saved in My palate and shapes the next answers.')}</span>
          )}
        </div>
      </div>
    </div>
  )
}
