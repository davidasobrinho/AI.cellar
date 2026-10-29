import type { ReactNode } from 'react'
import { Wine } from 'lucide-react'
import { t } from '../lib/i18n'
import type { Bottle, WineType } from '../types'
import { cn } from './ui'

// One wine as a line in any list: the same card as a place in the SOBRI Porto
// guide. A square photo, the wine's name and vintage as the title, then what it
// is, then small details. The name is how a shop or Vivino lists it
// ("Altano Reserva 2019"); the company behind it is a detail, not the title.

const GLASS: Partial<Record<WineType, string>> = {
  Red: 'bg-status-peak/15 text-status-peak',
  White: 'bg-cork/20 text-cork',
  Rosé: 'bg-sticker-red/10 text-sticker-red',
  Sparkling: 'bg-cork/15 text-cork',
}

export function wineTitle(name: string, vintage?: number | null) {
  return [name, vintage].filter(Boolean).join(' ')
}

// The company behind a wine, unless its name already says it ("Soalheiro Alvarinho" by Soalheiro).
export function producerNote(name: string, producer?: string) {
  const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return producer && !plain(name).includes(plain(producer)) ? producer : ''
}

// What the wine is: type, region and grapes, in that order.
export function wineSubtitle(w: { type: WineType; region: string; grapes?: string }) {
  return [t(w.type), t(w.region), w.grapes].filter(Boolean).join(' · ')
}

export function Thumb({ src, type, className }: { src?: string | null; type: WineType; className?: string }) {
  return (
    <span
      className={cn(
        'relative flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted',
        !src && (GLASS[type] ?? 'bg-muted text-muted-foreground'),
        className,
      )}
    >
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : <Wine className="size-6 opacity-70" aria-hidden="true" />}
    </span>
  )
}

interface Props {
  title: string
  subtitle?: string
  thumb?: string | null
  type: WineType
  // The small mono line under the subtitle: status, producer, date.
  meta?: ReactNode
  // Something on the right: bottles left, stars, a price.
  aside?: ReactNode
  dim?: boolean
  onClick?: () => void
}

export function WineCard({ title, subtitle, thumb, type, meta, aside, dim, onClick }: Props) {
  const body = (
    <>
      <Thumb src={thumb} type={type} />
      <span className="min-w-0">
        <span className="sb-title block text-[15px] leading-tight">{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-[13.5px] leading-snug text-muted-foreground">{subtitle}</span>}
        {meta && (
          <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] uppercase tracking-[0.04em] text-muted-foreground">
            {meta}
          </span>
        )}
      </span>
      {aside && <span className="flex shrink-0 flex-col items-end gap-1 text-sm tabular-nums">{aside}</span>}
    </>
  )
  const layout = cn(
    'grid w-full items-center gap-3.5 rounded-md px-2 py-2.5 text-left transition-colors',
    aside ? 'grid-cols-[72px_1fr_auto]' : 'grid-cols-[72px_1fr]',
    dim && 'opacity-50',
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(layout, 'hover:bg-muted')}>
      {body}
    </button>
  ) : (
    <div className={layout}>{body}</div>
  )
}

// A bottle in a cellar, ready for a WineCard.
export function bottleCard(b: Bottle) {
  return { title: wineTitle(b.name, b.vintage), subtitle: wineSubtitle(b), thumb: b.thumb, type: b.type }
}
