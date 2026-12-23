import { useState } from 'react'
import type { ComponentProps } from 'react'
import { t } from '../lib/i18n'
import { BAND_LABELS, cellarValue, euros, priceBand } from '../lib/price'
import type { PriceBand } from '../lib/price'
import { STATUS_ORDER, comingUp, drinkingWindow, openFirst } from '../lib/windows'
import type { WindowStatus } from '../lib/windows'
import type { Bottle, Cellar } from '../types'
import { STATUS_BG, StatusBadge, StatusDot, Sticker, WindowBar } from './status'
import { CellarArt } from './CellarArt'
import { cn } from './ui'
import { WineCard, bottleCard, producerNote, wineTitle } from './WineCard'

const YEAR = new Date().getFullYear()
const wholeEuros = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

type Select = (bottle: Bottle) => void

// Statuses that mean "you can open it tonight".
export const READY: WindowStatus[] = ['Drink soon', 'At peak', 'Ready any time', 'Ready']

// Bottles worth opening now, the most time-sensitive first.
export function readyToDrink(bottles: Bottle[]): Bottle[] {
  return bottles
    .filter((b) => b.quantity > 0 && READY.includes(drinkingWindow(b).status))
    .sort(
      (a, b) =>
        READY.indexOf(drinkingWindow(a).status) - READY.indexOf(drinkingWindow(b).status) ||
        (drinkingWindow(a).dates?.drinkUntil ?? Infinity) - (drinkingWindow(b).dates?.drinkUntil ?? Infinity),
    )
}

interface SummaryProps {
  bottles: Bottle[]
  activeStatus: WindowStatus | null
  onStatusChange: (status: WindowStatus | null) => void
}

export function CellarSummary({ bottles, activeStatus, onStatusChange }: SummaryProps) {
  const value = cellarValue(bottles)
  const count = (of: Bottle[]) => of.reduce((sum, b) => sum + b.quantity, 0)
  const counts = STATUS_ORDER.map((status) => ({
    status,
    n: count(bottles.filter((b) => drinkingWindow(b).status === status)),
  })).filter(({ n }) => n > 0)
  const bands = (Object.keys(BAND_LABELS) as PriceBand[]).map((band) => ({
    band,
    n: count(bottles.filter((b) => priceBand(b.priceToday) === band)),
  }))

  return (
    <section aria-label={t('Cellar')} className="flex flex-col gap-6">
      <dl className="grid grid-cols-3 divide-x border-y">
        <Stat label={t('Bottles')} value={value.bottles.toString()} />
        <Stat label={t('Ready to drink')} value={count(readyToDrink(bottles)).toString()} />
        <Stat
          label={t('Est. value')}
          value={wholeEuros.format(value.total)}
          note={value.pricedBottles < value.bottles ? t('{n} without price', { n: value.bottles - value.pricedBottles }) : undefined}
        />
      </dl>

      {value.bottles > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
            {counts.map(({ status, n }) => (
              <div
                key={status}
                className={cn(STATUS_BG[status], 'h-full transition-opacity', activeStatus && activeStatus !== status && 'opacity-20')}
                style={{ width: `${(n / value.bottles) * 100}%` }}
              />
            ))}
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('Drinking window')}>
            <FilterChip active={activeStatus === null} onClick={() => onStatusChange(null)}>
              {t('All')}
            </FilterChip>
            {counts.map(({ status, n }) => (
              <FilterChip key={status} active={activeStatus === status} onClick={() => onStatusChange(activeStatus === status ? null : status)}>
                <span className={cn('size-1.5 rounded-full', STATUS_BG[status])} aria-hidden="true" />
                {t(status)}
                <span className="tabular-nums text-muted-foreground">{n}</span>
              </FilterChip>
            ))}
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {bands.map(({ band, n }) => (
              <li key={band} className="flex items-center gap-2">
                <Sticker price={band === 'green' ? 0 : band === 'blue' ? 10 : 31} />
                {BAND_LABELS[band]}
                <span className="tabular-nums text-foreground">{n}</span>
              </li>
            ))}
            {value.average !== null && (
              <li>
                {t('Average bottle')} <span className="tabular-nums text-foreground">{wholeEuros.format(value.average)}</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </section>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-5 text-center">
      <dt className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</dt>
      <dd className="font-serif text-4xl font-light leading-none tabular-nums md:text-5xl">{value}</dd>
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
    </div>
  )
}

// A filter chip as in the Porto guide. "sub" is the quieter second row: outlined when selected.
export function FilterChip({
  active,
  sub = false,
  children,
  className,
  ...props
}: ComponentProps<'button'> & { active: boolean; sub?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex shrink-0 items-center gap-[7px] rounded-full border transition-colors',
        sub ? 'h-8 px-2.5 text-[13px]' : 'h-[34px] px-3 text-[13.5px]',
        active
          ? sub
            ? 'border-foreground bg-muted ring-1 ring-inset ring-foreground'
            : 'border-foreground bg-foreground text-background [&_.text-muted-foreground]:text-background/70 [&_[data-dot]]:ring-[1.5px]'
          : 'border-foreground/25 bg-transparent hover:border-foreground/50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (id: T) => void
  label: string
}) {
  return (
    <div className="inline-flex rounded-full bg-muted p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-7 rounded-full px-3 text-xs transition-colors',
            value === o.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const EMPTY = <p className="py-16 text-center text-sm text-muted-foreground">{t('No bottles here yet.')}</p>

// A bottle as a card: status and producer underneath, bottles left and price sticker on the right.
export function BottleCard({ bottle: b, onSelect, cellarName }: { bottle: Bottle; onSelect: Select; cellarName?: string }) {
  const w = drinkingWindow(b)
  return (
    <WineCard
      {...bottleCard(b)}
      dim={b.quantity === 0}
      onClick={() => onSelect(b)}
      meta={
        <>
          <StatusBadge status={w.status} className="text-[11px] tracking-[0.04em]" />
          {producerNote(b.name, b.producer) && <span>· {producerNote(b.name, b.producer)}</span>}
          {cellarName && <span>· {cellarName}</span>}
        </>
      }
      aside={
        <>
          <span className="flex items-center gap-1.5">
            <Sticker price={b.priceToday} />
            {b.quantity}
            <span className="text-muted-foreground">×</span>
          </span>
          {w.dates && <span className="text-[11px] text-muted-foreground">{w.dates.drinkUntil}</span>}
        </>
      }
    />
  )
}

export function ReadyToDrink({ bottles, onSelect }: { bottles: Bottle[]; onSelect: Select }) {
  const ready = readyToDrink(bottles).slice(0, 4)
  if (ready.length === 0) return null
  return (
    <section aria-labelledby="ready" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="ready" className="sb-title text-base">
          {t('Ready to drink')}
        </h2>
        <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('Closing windows first')}</span>
      </div>
      <ul className="flex flex-col">
        {ready.map((b) => (
          <li key={b.id}>
            <BottleCard bottle={b} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </section>
  )
}

// Bottles to open before their best years pass: the first three, and the rest on request.
export function OpenFirst({ bottles, onSelect }: { bottles: Bottle[]; onSelect: Select }) {
  const [all, setAll] = useState(false)
  const list = openFirst(bottles)
  if (list.length === 0) return null
  const shown = all ? list : list.slice(0, 3)
  return (
    <section aria-labelledby="open-first" className="flex flex-col gap-2 rounded-2xl border border-foreground/30 p-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="open-first" className="sb-title text-base">
          {t('Open these first')}
        </h2>
        <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('Before their best years pass')}</span>
      </div>
      <ul className="flex flex-col">
        {shown.map((b) => (
          <li key={b.id}>
            <BottleCard bottle={b} onSelect={onSelect} />
          </li>
        ))}
      </ul>
      {list.length > 3 && (
        <button type="button" onClick={() => setAll(!all)} className="self-start text-xs text-primary underline underline-offset-4">
          {all ? t('Show fewer') : t('See all {n}', { n: list.length })}
        </button>
      )}
    </section>
  )
}

// What changes for each bottle this calendar year and next.
export function ComingUp({ bottles, onSelect }: { bottles: Bottle[]; onSelect: Select }) {
  const changes = comingUp(bottles, YEAR)
  return (
    <section aria-labelledby="coming-up" className="flex flex-col gap-3 border-b pb-4">
      <h2 id="coming-up" className="sb-title text-base">
        {t('Coming up')}
      </h2>
      {changes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('Nothing changes this year or next')}</p>
      ) : (
        [YEAR, YEAR + 1].map((year) => {
          const these = changes.filter((c) => c.year === year)
          if (these.length === 0) return null
          return (
            <div key={year} className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{year === YEAR ? t('This year') : year}</span>
              <ul className="flex flex-col">
                {these.map(({ bottle, change }) => (
                  <li key={`${bottle.id}-${change}`}>
                    <button
                      type="button"
                      onClick={() => onSelect(bottle)}
                      className="flex w-full items-baseline justify-between gap-3 rounded-md py-1.5 text-left text-sm hover:bg-accent/60"
                    >
                      <span className="sb-title truncate">{wineTitle(bottle.name, bottle.vintage)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{t(change)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })
      )}
    </section>
  )
}

export function WineList({ bottles, onSelect, cellarOf }: { bottles: Bottle[]; onSelect: Select; cellarOf?: (b: Bottle) => string }) {
  if (bottles.length === 0) return EMPTY
  return (
    <ul className="flex flex-col">
      {bottles.map((b) => (
        <li key={b.id}>
          <BottleCard bottle={b} onSelect={onSelect} cellarName={cellarOf?.(b)} />
        </li>
      ))}
    </ul>
  )
}

const START = YEAR - 6
const END = YEAR + 24
const TICKS = Array.from({ length: 7 }, (_, i) => START + i * 5)

// Every wine's window on one shared line of years. Wines without dates are left out.
export function TimelineView({ bottles, onSelect }: { bottles: Bottle[]; onSelect: Select }) {
  const dated = bottles
    .map((b) => ({ b, w: drinkingWindow(b) }))
    .filter(({ w }) => w.dates)
    .sort((x, y) => x.w.dates!.peakFrom - y.w.dates!.peakFrom)
  if (dated.length === 0) return EMPTY
  const pct = (year: number) => `${((year - START) / (END - START)) * 100}%`

  return (
    <div className="overflow-x-auto border-b">
      <div className="min-w-[720px] px-5 py-4">
        <div className="grid grid-cols-[14rem_1fr] gap-6 pb-3">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">{t('Wine')}</span>
          <div className="relative h-4 text-[11px] tabular-nums text-muted-foreground">
            {TICKS.map((year) => (
              <span key={year} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: pct(year) }}>
                {year}
              </span>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 grid w-full grid-cols-[14rem_1fr] gap-6" aria-hidden="true">
            <span />
            <div className="relative">
              <div className="absolute inset-y-0 w-px bg-foreground/80" style={{ left: pct(YEAR + 0.5) }}>
                <span className="absolute -top-0.5 left-1.5 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background">
                  {t('Today')}
                </span>
              </div>
            </div>
          </div>

          <ul className="flex flex-col">
            {dated.map(({ b, w }) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => onSelect(b)}
                  className="grid w-full grid-cols-[14rem_1fr] items-center gap-6 rounded-md py-2.5 text-left transition-colors hover:bg-accent/60"
                >
                  <div className="flex min-w-0 flex-col gap-0.5 pl-1">
                    <span className="sb-title truncate text-sm">{wineTitle(b.name, b.vintage)}</span>
                    <StatusBadge status={w.status} />
                  </div>
                  <WindowBar dates={w.dates!} start={START} end={END} showToday={false} hold={w.status === 'Hold'} className="h-2.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

// The cellars as photo cards, two to a row, like collections in Vivino.
export function CellarGrid({
  cellars,
  bottles,
  canEdit,
  onOpen,
}: {
  cellars: Cellar[]
  bottles: Bottle[]
  canEdit: (cellarId: string) => boolean
  onOpen: (cellarId: string) => void
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
      {cellars.map((c, i) => {
        const inside = bottles.filter((b) => b.cellarId === c.id)
        const count = inside.reduce((n, b) => n + b.quantity, 0)
        const total = cellarValue(inside).total
        return (
          <li key={c.id}>
            <button type="button" onClick={() => onOpen(c.id)} className="flex w-full flex-col gap-2 text-left">
              <span className="relative block aspect-square w-full overflow-hidden rounded-md bg-muted">
                <CellarArt seed={c.id} index={i} className="size-full" />
                {!canEdit(c.id) && (
                  <span className="absolute left-2 top-2 rounded-full bg-background/90 px-2 py-0.5 text-[10px] uppercase tracking-wider">
                    {t('view')}
                  </span>
                )}
              </span>
              <span className="sb-title text-[15px] leading-tight">{t(c.name)}</span>
              <span className="-mt-1.5 text-[13px] text-muted-foreground">
                {count} {t(count === 1 ? 'bottle' : 'bottles')}
                {total > 0 && <> · {euros(total)}</>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// What the colours mean, price stickers and the drinking timeline: at the bottom, out of the way.
export function CellarDetails({ bottles }: { bottles: Bottle[] }) {
  const value = cellarValue(bottles)
  const count = (of: Bottle[]) => of.reduce((sum, b) => sum + b.quantity, 0)
  const counts = STATUS_ORDER.map((status) => ({
    status,
    n: count(bottles.filter((b) => drinkingWindow(b).status === status)),
  })).filter(({ n }) => n > 0)
  const bands = (Object.keys(BAND_LABELS) as PriceBand[]).map((band) => ({
    band,
    n: count(bottles.filter((b) => priceBand(b.priceToday) === band)),
  }))
  if (value.bottles === 0) return null

  return (
    <details className="group border-t pt-5">
      <summary className="sb-title flex cursor-pointer list-none items-center justify-between text-sm">
        {t('Details')}
        <span className="text-xs font-normal normal-case text-muted-foreground group-open:hidden">{t('Colours, prices, timeline')}</span>
      </summary>
      <div className="mt-5 flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('Drinking window')}</span>
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
            {counts.map(({ status, n }) => (
              <div key={status} className={cn(STATUS_BG[status], 'h-full')} style={{ width: `${(n / value.bottles) * 100}%` }} />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {counts.map(({ status, n }) => (
              <li key={status} className="flex items-center gap-2">
                <StatusDot status={status} />
                {t(status)}
                <span className="tabular-nums text-foreground">{n}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('Price stickers')}</span>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {bands.map(({ band, n }) => (
              <li key={band} className="flex items-center gap-2">
                <Sticker price={band === 'green' ? 0 : band === 'blue' ? 10 : 31} />
                {BAND_LABELS[band]}
                <span className="tabular-nums text-foreground">{n}</span>
              </li>
            ))}
            {value.average !== null && (
              <li>
                {t('Average bottle')} <span className="tabular-nums text-foreground">{wholeEuros.format(value.average)}</span>
              </li>
            )}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-[11px] uppercase tracking-widest text-muted-foreground">{t('How the timeline works')}</span>
          <p className="text-sm text-muted-foreground">
            {t('Each wine has a drinking window: when it starts to be good, its peak, and when it starts to fade. A wine read from its label gets a window for that wine and vintage; any other gets an estimate from its type, region and level. Both assume good storage.')}
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-status-ready" aria-hidden="true" />
              {t('Ready')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-status-peak" aria-hidden="true" />
              {t('At peak')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-status-soon" aria-hidden="true" />
              {t('Drink soon')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-status-hold" aria-hidden="true" />
              {t('Hold')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-0.5 bg-foreground" aria-hidden="true" />
              {t('Today')}
            </span>
          </div>
        </div>
      </div>
    </details>
  )
}
