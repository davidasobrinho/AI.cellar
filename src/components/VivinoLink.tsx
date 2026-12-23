import { ArrowUpRight } from 'lucide-react'
import { t } from '../lib/i18n'
import { vivinoUrl } from '../lib/vivino'
import { cn } from './ui'

// Opens Vivino's search for the wine in a new tab, or in the Vivino app when the phone has it.
export function VivinoLink({ wine, className }: { wine: Parameters<typeof vivinoUrl>[0]; className?: string }) {
  const href = vivinoUrl(wine)
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('flex items-center gap-1 self-start text-xs text-primary', className)}
    >
      {t('See ratings on Vivino')}
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </a>
  )
}
