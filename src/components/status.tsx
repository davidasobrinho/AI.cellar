import { BAND_LABELS, priceBand } from '../lib/price'
import type { WindowStatus } from '../lib/windows'
import type { DrinkWindow } from '../types'
import { cn } from './ui'
import { t } from '../lib/i18n'

export const STATUS_TEXT: Record<WindowStatus, string> = {
  'Drink soon': 'text-status-soon',
  'At peak': 'text-status-peak',
  Ready: 'text-status-ready',
  'Ready any time': 'text-status-ready',
  Wait: 'text-status-wait',
  Hold: 'text-status-hold',
  'Past best': 'text-muted-foreground',
  Unknown: 'text-muted-foreground',
}

export const STATUS_BG: Record<WindowStatus, string> = {
  'Drink soon': 'bg-status-soon',
  'At peak': 'bg-status-peak',
  Ready: 'bg-status-ready',
  'Ready any time': 'bg-status-ready',
  Wait: 'bg-status-wait',
  Hold: 'bg-status-hold',
  'Past best': 'bg-muted-foreground',
  Unknown: 'bg-border',
}

export function StatusBadge({ status, className }: { status: WindowStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[10px] font-normal uppercase tracking-[0.2em] whitespace-nowrap',
        STATUS_TEXT[status],
        className,
      )}
    >
      <StatusDot status={status} className="size-1.5" />
      {t(status)}
    </span>
  )
}

// The status colour as a dot, with a thin light ring so it shows on a dark chip too.
export function StatusDot({ status, className }: { status: WindowStatus; className?: string }) {
  return <span data-dot className={cn('inline-block size-2 shrink-0 rounded-full ring-1 ring-background', STATUS_BG[status], className)} aria-hidden="true" />
}

const STICKER = { green: 'bg-sticker-green', blue: 'bg-sticker-blue', red: 'bg-sticker-red' }

// The round price sticker: green below €10, blue €10 to €30, red above €30.
export function Sticker({ price, className }: { price: number | null; className?: string }) {
  const band = priceBand(price)
  return (
    <span
      title={band ? BAND_LABELS[band] : t('No price yet')}
      className={cn(
        'inline-block size-3 shrink-0 rounded-full',
        band ? STICKER[band] : 'border border-dashed border-input',
        className,
      )}
    />
  )
}

const YEAR = new Date().getFullYear()

interface WindowBarProps {
  dates: DrinkWindow
  start: number
  end: number
  showToday?: boolean
  // A wine kept on purpose: the whole window in the hold colour.
  hold?: boolean
  className?: string
}

// The drinking window drawn on a line of years, with the peak in a darker colour.
// Each part in the colour of its status dot: ready, at peak, then drink soon.
export function WindowBar({ dates, start, end, showToday = true, hold = false, className }: WindowBarProps) {
  const year = YEAR
  const span = end - start
  const clamp = (y: number) => Math.min(Math.max(y, start), end)
  const left = (y: number) => `${((clamp(y) - start) / span) * 100}%`
  const width = (from: number, to: number) => `${(Math.max(0, clamp(to) - clamp(from)) / span) * 100}%`

  return (
    <div
      className={cn('relative h-2 w-full bg-muted', className)}
      role="img"
      aria-label={`Drink from ${dates.drinkFrom}, peak ${dates.peakFrom} to ${dates.peakTo}, drink until ${dates.drinkUntil}`}
    >
      {hold ? (
        <div
          className="absolute inset-y-0 bg-status-hold"
          style={{ left: left(dates.drinkFrom), width: width(dates.drinkFrom, dates.drinkUntil) }}
        />
      ) : (
        <>
          <div
            className="absolute inset-y-0 bg-status-ready"
            style={{ left: left(dates.drinkFrom), width: width(dates.drinkFrom, dates.peakFrom) }}
          />
          <div
            className="absolute inset-y-0 bg-status-peak"
            style={{ left: left(dates.peakFrom), width: width(dates.peakFrom, dates.peakTo) }}
          />
          <div
            className="absolute inset-y-0 bg-status-soon"
            style={{ left: left(dates.peakTo), width: width(dates.peakTo, dates.drinkUntil) }}
          />
        </>
      )}
      {showToday && year >= start && year <= end && (
        <div
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 bg-foreground"
          style={{ left: left(year + 0.5) }}
          aria-hidden="true"
        />
      )}
    </div>
  )
}
