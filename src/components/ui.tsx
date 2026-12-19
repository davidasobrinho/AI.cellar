import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { clsx } from 'clsx'
import type { ClassValue } from 'clsx'
import { Moon, Sun, X } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import { t } from '../lib/i18n'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const BUTTON = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
  outline: 'border-border bg-background hover:bg-muted',
  ghost: 'hover:bg-muted',
  danger: 'text-destructive hover:bg-destructive/10',
}

export function Button({
  variant = 'default',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof BUTTON }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 text-sm whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4',
        BUTTON[variant],
        className,
      )}
      {...props}
    />
  )
}

// Light and dark: follows the phone until switched, then remembers the choice on this device.
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  function toggle() {
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#161718' : '#ffffff')
    try {
      localStorage.setItem('sobri-theme', next)
    } catch {
      // Private browsing: the switch still works for this visit.
    }
    setDark(!dark)
  }
  return (
    <button
      type="button"
      onClick={toggle}
      className="flex size-10 items-center justify-center rounded-full border text-muted-foreground transition-colors hover:text-foreground"
    >
      {dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
      <span className="sr-only">{dark ? t('Light mode') : t('Dark mode')}</span>
    </button>
  )
}

// Lets a form in a sheet say that it holds something not saved yet, so that closing
// the sheet asks first.
const Unsaved = createContext<(unsaved: boolean) => void>(() => undefined)
export function useUnsaved(unsaved: boolean) {
  const tell = useContext(Unsaved)
  useEffect(() => {
    tell(unsaved)
    return () => tell(false)
  }, [tell, unsaved])
}

// What to show while the AI works. After a while it says that the wait is normal.
const SLOW_MS = 15_000
export function WaitNote({ children }: { children?: ReactNode }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {slow ? t('Still working. A weak signal makes this slower.') : children}
    </p>
  )
}

// A panel that slides over the page from the right, full width on a phone.
// The phone's back button closes the open sheet instead of leaving the app. An open sheet
// adds one step to the browser's history; closing it another way takes that step out again.
let openSheets = 0
const onSheetStep = () => Boolean((window.history.state as { sheet?: boolean } | null)?.sheet)
const addSheetStep = () => window.history.pushState({ sheet: true }, '')
function useBackCloses(open: boolean, close: () => boolean) {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  }, [close])
  useEffect(() => {
    if (!open) return
    openSheets++
    if (!onSheetStep()) addSheetStep()
    const onBack = () => {
      if (!onSheetStep() && !latest.current()) addSheetStep()
    }
    window.addEventListener('popstate', onBack)
    return () => {
      openSheets--
      window.removeEventListener('popstate', onBack)
      // Wait, because another sheet may be taking this one's place.
      setTimeout(() => {
        if (openSheets === 0 && onSheetStep()) window.history.back()
      })
    }
  }, [open])
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const unsaved = useRef(false)
  const tell = useCallback((now: boolean) => {
    unsaved.current = now
  }, [])
  const close = useCallback(() => {
    const ok = !unsaved.current || window.confirm(t('Close without saving? What you typed and photographed will be lost.'))
    if (ok) onClose()
    return ok
  }, [onClose])
  useBackCloses(open, close)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, close])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className="absolute inset-y-0 right-0 flex w-full flex-col bg-background shadow-xl sm:max-w-md"
      >
        {/* Outside the part that scrolls, so it is always in reach. */}
        <button
          type="button"
          onClick={close}
          className="absolute right-4 top-4 z-10 flex size-11 items-center justify-center rounded-full border border-background/40 bg-foreground text-background shadow-md"
        >
          <X className="size-6" aria-hidden="true" />
          <span className="sr-only">{t('Close')}</span>
        </button>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Unsaved.Provider value={tell}>{children}</Unsaved.Provider>
        </div>
      </div>
    </div>
  )
}

export function SheetHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2 border-b p-6 pr-20">
      <span className="text-xs uppercase tracking-widest text-muted-foreground">{eyebrow}</span>
      <h2 className="sb-title text-xl leading-tight text-balance">{title}</h2>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </header>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-[11px] font-normal uppercase tracking-[0.25em]">{children}</h3>
}

const LABEL = 'text-[10px] uppercase tracking-[0.2em] text-muted-foreground'
const INPUT =
  'h-10 min-w-0 border-b border-input bg-transparent text-sm tabular-nums outline-none placeholder:text-muted-foreground/60 focus-visible:border-primary'

export function Field({
  label,
  onChange,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'onChange'> & { label: string; onChange: (value: string) => void }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className={LABEL}>{label}</span>
      <input className={INPUT} onChange={(e) => onChange(e.target.value)} {...props} />
    </label>
  )
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly (T | { value: T; label: string })[]
  onChange: (value: T) => void
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className={LABEL}>{label}</span>
      <select className={INPUT} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => {
          const option = typeof o === 'string' ? { value: o, label: t(o) } : o
          return (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          )
        })}
      </select>
    </label>
  )
}
