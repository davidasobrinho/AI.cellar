import { useState } from 'react'
import { Lock, Pencil, Plus, Trash2, Wine as WineIcon } from 'lucide-react'
import { BAND_LABELS, euros, priceBand } from '../lib/price'
import { STATUS_DESCRIPTION, drinkingWindow } from '../lib/windows'
import { AGE_VERDICTS } from '../types'
import type { AgeVerdict, Bottle, LabelDetails, Opening } from '../types'
import { styleStructure } from '../lib/structure'
import { changeOpening, changeOpinion, openBottle, starsOf, undoOpening } from '../lib/taste'
import { Stars, TagPicker } from './Journal'
import { StructureBars } from './PalateGraph'
import { StatusBadge, Sticker, WindowBar } from './status'
import { Button, Field, SectionTitle, SheetHeader, cn, useUnsaved } from './ui'
import { locale, t } from '../lib/i18n'
import { servingTips } from '../lib/serving'
import { VivinoLink } from './VivinoLink'

interface Props {
  bottle: Bottle
  cellarName: string
  onChange: (bottle: Bottle) => void
  onEdit: () => void
  onDelete: () => void
  // A cellar a friend shares to look at only.
  readOnly?: boolean
}

const YEAR = new Date().getFullYear()
const NOTHING_SAID: Opening = { date: '', stars: null, note: '', tags: [] }

export function WineDetail({ bottle, cellarName, onChange, onEdit, onDelete, readOnly = false }: Props) {
  // The opening being rated, by date. One left without a rating is ready to be rated.
  const latest = bottle.openings[0]
  const [rating, setRating] = useState<string | null>(latest && starsOf(latest) === null ? latest.date : null)
  const rated = bottle.openings.find((o) => o.date === rating)
  const w = drinkingWindow(bottle)
  const band = priceBand(bottle.priceToday)
  const start = w.dates ? Math.min(w.dates.drinkFrom, YEAR) - 2 : 0
  const end = w.dates ? Math.max(w.dates.drinkUntil, YEAR) + 2 : 0

  const open = () => {
    const date = new Date().toISOString()
    onChange(openBottle(bottle, date))
    setRating(date)
  }
  const undo = () => onChange(undoOpening(bottle))

  return (
    <>
      {bottle.thumb && <img src={bottle.thumb} alt="" className="aspect-[3/2] w-full object-cover" />}
      <SheetHeader eyebrow={[t(bottle.type), t(bottle.region)].join(' · ')} title={[bottle.name, bottle.vintage].filter(Boolean).join(' ')}>
        {[bottle.grapes, bottle.producer].filter(Boolean).join(' · ')}
        <VivinoLink wine={bottle} className="mt-2" />
      </SheetHeader>

      <section className="flex flex-col gap-5 border-b p-6">
        <div className="flex items-center justify-between">
          <SectionTitle>{t('Drinking window')}</SectionTitle>
          <StatusBadge status={w.status} />
        </div>

        <div className="border-l-2 border-primary bg-muted/70 p-4">
          <p className="text-lg leading-snug">{w.hint}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t(STATUS_DESCRIPTION[w.status])}</p>
        </div>

        {w.dates && (
          <>
            <div className="flex flex-col gap-2">
              <WindowBar dates={w.dates} start={start} end={end} hold={w.status === 'Hold'} className="h-3" />
              <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
                <span>{start}</span>
                <span className="font-normal text-foreground">{t('Today · {year}', { year: YEAR })}</span>
                <span>{end}</span>
              </div>
            </div>

            <dl className="grid grid-cols-3 divide-x border-y">
              {[
                ['Drinkable', `${w.dates.drinkFrom}`],
                ['Peak', `${w.dates.peakFrom}–${w.dates.peakTo}`],
                ['Drink by', `${w.dates.drinkUntil}`],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col items-center gap-1 py-3">
                  <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{t(label)}</dt>
                  <dd className="text-sm font-normal tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {!readOnly && (
          <Button
            variant="outline"
            className="self-start"
            aria-pressed={Boolean(bottle.hold)}
            onClick={() => onChange({ ...bottle, hold: !bottle.hold })}
          >
            <Lock aria-hidden="true" />
            {t(bottle.hold ? 'Free it to drink' : 'Do not open')}
          </Button>
        )}
        {servingTips(bottle, w, YEAR).length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{t('When you open it')}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {servingTips(bottle, w, YEAR).map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{w.why}</p>
      </section>

      <section className="flex flex-col gap-4 border-b p-6">
        <SectionTitle>{t('Structure')}</SectionTitle>
        <StructureBars structure={bottle.structure ?? styleStructure(bottle)} />
        <p className="text-xs text-muted-foreground">
          {t(bottle.structure ? 'Estimated for this wine.' : 'Estimated from its type, region and level, not this producer.')}
        </p>
      </section>

      {bottle.label && <LabelSection bottle={bottle} label={bottle.label} />}

      <section className="flex flex-col gap-4 border-b p-6">
        <SectionTitle>{t('In your cellar')}</SectionTitle>
        <div className="flex flex-col">
          <span className="font-serif text-4xl font-light tabular-nums">
            {bottle.quantity}{' '}
            <span className="text-base font-normal text-muted-foreground">{t(bottle.quantity === 1 ? 'bottle' : 'bottles')}</span>
          </span>
          <span className="text-sm text-muted-foreground">{[cellarName, bottle.location].filter(Boolean).join(' · ')}</span>
        </div>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Price term={t('Price today')} value={bottle.priceToday} />
          <Price term={t('Price paid')} value={bottle.pricePaid} />
          <Price term={t('Total value')} value={bottle.priceToday === null ? null : bottle.priceToday * bottle.quantity} />
        </dl>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Sticker price={bottle.priceToday} />
          {band ? t('{band} sticker', { band: BAND_LABELS[band] }) : t('No price yet, so no sticker')}
        </p>
        {bottle.notes && <p className="border border-dashed p-3 text-sm text-muted-foreground">{bottle.notes}</p>}
        {!readOnly && (
          <Button variant="outline" className="self-start" onClick={() => onChange({ ...bottle, quantity: bottle.quantity + 1 })}>
            <Plus aria-hidden="true" />
            {t('Add one more bottle')}
          </Button>
        )}
      </section>

      <section className="flex flex-col gap-4 border-b p-6">
        <SectionTitle>{t(readOnly ? 'Opened' : 'Open and rate')}</SectionTitle>
        {readOnly ? (
          <p className="text-sm text-muted-foreground">{t('This cellar is shared with you to look at. Only its owners can open or change bottles.')}</p>
        ) : (
          <>
            <Button className="h-11" onClick={open} disabled={bottle.quantity === 0}>
              <WineIcon aria-hidden="true" />
              {t('Open a bottle')}
            </Button>
            {!rated && (bottle.quantity > 0 || bottle.opinion) && (
              <RateOpening
                key="opinion"
                opening={bottle.opinion ?? NOTHING_SAID}
                onChange={(change) => onChange(changeOpinion(bottle, new Date().toISOString(), change))}
              />
            )}
            {rated && (
              <RateOpening
                key={rated.date}
                opening={rated}
                askAge
                onChange={(change) => onChange(changeOpening(bottle, rated.date, change))}
                onDone={() => setRating(null)}
              />
            )}
          </>
        )}

        {bottle.openings.length > 0 && (
          <ul className="flex flex-col divide-y border-y text-sm">
            {bottle.openings.map((o, i) => (
              <li key={o.date} className="flex items-baseline justify-between gap-3 py-2">
                <span>
                  <span className="tabular-nums text-muted-foreground">{new Date(o.date).toLocaleDateString(locale)}</span>
                  {starsOf(o) !== null && ` · ${starsOf(o)}★`}
                  {o.tags && o.tags.length > 0 && ` · ${o.tags.map((tag) => t(tag)).join(', ')}`}
                  {o.age && ` · ${t(o.age)}`}
                  {o.note && ` · ${o.note}`}
                </span>
                {!readOnly && (
                  <span className="flex shrink-0 gap-3 text-xs text-primary">
                    {o.date !== rating && (
                      <button type="button" onClick={() => setRating(o.date)} className="underline underline-offset-4">
                        {t(starsOf(o) === null ? 'Rate it' : 'Edit')}
                      </button>
                    )}
                    {i === 0 && (
                      <button type="button" onClick={undo} className="underline underline-offset-4">
                        {t('Undo')}
                      </button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={cn('mt-auto flex justify-between gap-2 p-6', readOnly && 'hidden')}>
        <Button
          variant="danger"
          onClick={() => window.confirm(t('Remove {name} from the cellar?', { name: bottle.name })) && onDelete()}
        >
          <Trash2 aria-hidden="true" />
          {t('Remove')}
        </Button>
        <Button variant="outline" onClick={onEdit}>
          <Pencil aria-hidden="true" />
          {t('Edit')}
        </Button>
      </div>
    </>
  )
}

// What the person thought of the wine, before or after marking a bottle as opened. Every tap is saved at once, and the
// note when they leave the box.
function RateOpening({
  opening,
  onChange,
  onDone,
  askAge,
}: {
  opening: Opening
  onChange: (change: Partial<Opening>) => void
  onDone?: () => void
  // Only for a bottle actually opened: its age moves the window of the bottles left.
  askAge?: boolean
}) {
  const [note, setNote] = useState(opening.note)
  const [savedNote, setSavedNote] = useState(opening.note)
  const stars = starsOf(opening)
  useUnsaved(note !== savedNote)
  const saveNote = () => {
    if (note === savedNote) return
    onChange({ note })
    setSavedNote(note)
  }

  return (
    <div className="flex flex-col gap-4 border-l-2 border-primary bg-muted/70 p-4">
      <p className="text-lg leading-snug">{t('How was it?')}</p>
      <Stars value={stars} onChange={(n) => onChange({ stars: stars === n ? null : n, rating: null })} />
      <TagPicker value={opening.tags ?? []} onChange={(tags) => onChange({ tags })} />
      {askAge && <AgePicker value={opening.age ?? null} onChange={(age) => onChange({ age })} />}
      <Field label={t('Occasion, food, what you thought')} value={note} onChange={setNote} onBlur={saveNote} />
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-xs text-muted-foreground">
          {t(stars === null ? 'Tap the stars to add it to My palate.' : 'Saved in My palate.')}
        </p>
        {onDone && (
          <Button variant="outline" onClick={onDone}>
            {t('Done')}
          </Button>
        )}
      </div>
    </div>
  )
}

function AgePicker({ value, onChange }: { value: AgeVerdict | null; onChange: (age: AgeVerdict | null) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm">{t('How was its age?')}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('How was its age?')}>
        {AGE_VERDICTS.map((age) => (
          <button
            key={age}
            type="button"
            aria-pressed={value === age}
            onClick={() => onChange(value === age ? null : age)}
            className={cn(
              'h-8 rounded-full border px-3 text-xs transition-colors',
              value === age ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
            )}
          >
            {t(age)}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('It moves the window of the bottles left, and of similar wines in this cellar.')}</p>
    </div>
  )
}

function Price({ term, value }: { term: string; value: number | null }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{term}</dt>
      <dd className="tabular-nums">{value === null ? '–' : euros(value)}</dd>
    </div>
  )
}

function LabelSection({ bottle, label }: { bottle: Bottle; label: LabelDetails }) {
  const front = [
    ['Designation', label.designation],
    ['Classification', label.classification],
    ['Sub-region', label.subRegion],
    ['Grapes', bottle.grapes ?? ''],
    ['Ageing', label.ageing],
  ]
  const back = [
    ['Alcohol', label.alcohol === null ? '' : `${label.alcohol}% vol`],
    ['Volume', label.volume],
    ['Closure', label.closure],
    ['Lot', label.lot],
    ['Bottled by', label.bottledBy],
  ]

  return (
    <section className="flex flex-col gap-5 border-b p-6">
      <div className="flex items-baseline justify-between">
        <SectionTitle>{t('Label')}</SectionTitle>
      </div>

      <div className="flex flex-col items-center gap-1 border border-foreground/80 px-4 py-6 text-center outline outline-1 outline-offset-4 outline-border">
        <span className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">{bottle.producer}</span>
        <span className="sb-title text-xl leading-tight text-balance">{bottle.name}</span>
        <span className="text-sm tabular-nums">{bottle.vintage}</span>
        <span className="mt-2 text-[11px] uppercase tracking-widest text-primary">
          {[label.designation, label.classification].filter(Boolean).join(' · ')}
        </span>
      </div>

      <div className="grid grid-cols-2 border-y">
        {[
          ['Serve at', label.serveAt || '–'],
          ['Decant', label.decant || t('Not needed')],
        ].map(([term, value]) => (
          <div key={term} className="flex flex-col gap-1 py-3 first:border-r first:pr-3 last:pl-3">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{t(term)}</span>
            <span className="text-sm font-normal">{value}</span>
          </div>
        ))}
      </div>

      <SpecList title={t('Front label')} items={front} />
      <SpecList title={t('Back label')} items={back} />

      {label.backLabel && (
        <figure className="flex flex-col gap-2">
          <figcaption className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('From the back label')}</figcaption>
          <blockquote className="text-sm leading-relaxed text-pretty">&ldquo;{label.backLabel}&rdquo;</blockquote>
        </figure>
      )}
    </section>
  )
}

function SpecList({ title, items }: { title: string; items: string[][] }) {
  const shown = items.filter(([, value]) => value)
  if (shown.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-[11px] uppercase tracking-widest text-muted-foreground">{title}</h4>
      <dl className="flex flex-col">
        {shown.map(([term, value]) => (
          <div key={term} className="flex items-baseline gap-2 py-1 text-sm">
            <dt className="shrink-0 text-muted-foreground">{t(term)}</dt>
            <span className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-foreground/30" aria-hidden="true" />
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
