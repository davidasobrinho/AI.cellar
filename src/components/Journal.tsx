import { useId, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import { Camera, Loader2, Star, ThumbsDown, ThumbsUp } from 'lucide-react'
import { aiEnabled, resizeToDataUrl, thumbnail } from '../lib/ai'
import { locale, t } from '../lib/i18n'
import { scanLabel } from '../lib/scan'
import type { FriendJournal, Photos } from '../lib/store'
import { newId } from '../lib/store'
import { ratedWines, starsOf } from '../lib/taste'
import { REGIONS, TASTE_TAGS, WINE_TYPES } from '../types'
import type { Bottle, BuyingRules, Journal as JournalData, Profile, Tasting } from '../types'
import { PalateSummary } from './Palate'
import { Button, Field, SectionTitle, SelectField, Sheet, SheetHeader, cn } from './ui'
import { FilterChip } from './views'
import { Thumb, WineCard, producerNote, wineSubtitle, wineTitle } from './WineCard'

export function Stars({ value, onChange, size = 'md' }: { value: number | null; onChange?: (stars: number) => void; size?: 'sm' | 'md' }) {
  const icon = size === 'sm' ? 'size-3.5' : 'size-7'
  return (
    <span className="inline-flex gap-0.5" aria-label={value ? t('{n} out of 5 stars', { n: value }) : t('Not rated')}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value !== null && n <= value
        const star = <Star className={cn(icon, on ? 'fill-primary text-primary' : 'text-input')} aria-hidden="true" />
        return onChange ? (
          <button key={n} type="button" onClick={() => onChange(n)} className="p-0.5" aria-label={t('{n} stars', { n })}>
            {star}
          </button>
        ) : (
          <span key={n}>{star}</span>
        )
      })}
    </span>
  )
}

export function TagPicker({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {TASTE_TAGS.map((tag) => {
        const on = value.includes(tag)
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== tag) : [...value, tag])}
            className={cn(
              'h-8 rounded-full border px-3 text-xs transition-colors',
              on ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
            )}
          >
            {t(tag)}
          </button>
        )
      })}
    </div>
  )
}

const blank = (): Tasting => ({
  id: newId(),
  date: new Date().toISOString(),
  wine: '',
  producer: '',
  type: 'Red',
  region: 'Douro',
  stars: null,
  tags: [],
  note: '',
  vintage: null,
  price: null,
  place: '',
  wantToBuy: false,
  structure: null,
})

const numberOrNull = (value: string): number | null => {
  const n = Number(value.replace(',', '.'))
  return value.trim() === '' || Number.isNaN(n) ? null : n
}

interface FormProps {
  entry: Tasting | null
  photo?: string
  // Opened from To buy: the wine starts on the list to buy.
  toBuy?: boolean
  // photo: a new photo, null to remove it, undefined to leave it as it is.
  onSave: (entry: Tasting, photo: string | null | undefined) => void
}

export function JournalForm({ entry, photo: savedPhoto, toBuy = false, onSave }: FormProps) {
  const [draft, setDraft] = useState<Tasting>(() =>
    entry ? { ...blank(), ...entry, stars: starsOf(entry) } : { ...blank(), wantToBuy: toBuy },
  )
  const [photo, setPhoto] = useState<string | null | undefined>(undefined)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const photoId = useId()
  const set = <K extends keyof Tasting>(key: K, value: Tasting[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const shownPhoto = photo === undefined ? savedPhoto : photo

  const takePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    try {
      const full = await resizeToDataUrl(file)
      setPhoto(await thumbnail(full))
      if (!aiEnabled) return
      setScanning(true)
      const read = await scanLabel([full])
      setDraft((d) => ({
        ...d,
        wine: read.name || d.wine,
        producer: read.producer,
        vintage: read.vintage,
        type: read.type,
        region: read.region,
        structure: read.structure ?? null,
      }))
    } catch (err) {
      setError(t('The label could not be read. {why}', { why: err instanceof Error ? err.message : '' }))
    } finally {
      setScanning(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // Without a rating it is a wine to remember, so it goes on the list to buy.
    onSave({ ...draft, rating: null, wantToBuy: draft.stars ? draft.wantToBuy : true }, photo)
  }

  return (
    <form onSubmit={submit} className="flex flex-col">
      <SheetHeader eyebrow={t(toBuy ? 'To buy' : 'My palate')} title={t(entry ? 'Edit wine' : toBuy ? 'A wine to buy' : 'A wine to remember')}>
        {t(
          toBuy
            ? "Snap the label in a shop, a restaurant or a friend's, and it goes on your list to buy."
            : "From anywhere: a restaurant, a shop shelf, a friend's table. Rate it now, or save it for later and rate it when you drink it.",
        )}
      </SheetHeader>

      <section className="flex flex-col gap-4 border-b p-6">
        <label htmlFor={photoId} className="flex cursor-pointer items-center gap-4 rounded-md border border-dashed p-3 transition-colors hover:border-primary">
          <Thumb src={shownPhoto} type={draft.type} />
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            {scanning ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
            {t(scanning ? 'Reading the label…' : aiEnabled ? 'Photo of the label: fills in the wine' : 'Photo of the label')}
          </span>
          <input id={photoId} type="file" accept="image/*" capture="environment" onChange={takePhoto} className="sr-only" />
        </label>
        <Field
          label={t('Wine, as on the label')}
          placeholder={t('Altano Reserva, Soalheiro Alvarinho')}
          value={draft.wine}
          onChange={(v) => set('wine', v)}
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Vintage')} inputMode="numeric" value={draft.vintage ?? ''} onChange={(v) => set('vintage', numberOrNull(v))} />
          <Field label={t('Producer')} placeholder="Symington, Sogrape…" value={draft.producer ?? ''} onChange={(v) => set('producer', v)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <SelectField label={t('Type')} value={draft.type} options={WINE_TYPES} onChange={(v) => set('type', v)} />
          <SelectField label={t('Region')} value={draft.region} options={REGIONS} onChange={(v) => set('region', v)} />
        </div>
      </section>

      <section className="flex flex-col gap-4 border-b p-6">
        <SectionTitle>{t('Your rating, if you have tasted it')}</SectionTitle>
        <Stars value={draft.stars ?? null} onChange={(n) => set('stars', n)} />
        <TagPicker value={draft.tags} onChange={(tags) => set('tags', tags)} />
        <Field label={t('What you thought')} value={draft.note} onChange={(v) => set('note', v)} />
      </section>

      <section className="flex flex-col gap-4 p-6">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Where')} placeholder={t("Restaurant, shop, friend's")} value={draft.place ?? ''} onChange={(v) => set('place', v)} />
          <Field label={t('Price (€)')} inputMode="decimal" value={draft.price ?? ''} onChange={(v) => set('price', numberOrNull(v))} />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={Boolean(draft.wantToBuy)} onChange={(e) => set('wantToBuy', e.target.checked)} className="size-4 accent-primary" />
          {t('I want to buy this one')}
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-2 h-11 tracking-wide">
          {t(entry ? 'Save changes' : draft.stars ? 'Add to my palate' : 'Save to buy')}
        </Button>
      </section>
    </form>
  )
}

// A journal entry as a card. Shared by My palate, To buy and friends' lists.
function EntryCard({ entry, photo, aside, onClick }: { entry: Tasting; photo?: string; aside?: ReactNode; onClick?: () => void }) {
  const stars = starsOf(entry)
  return (
    <WineCard
      title={wineTitle(entry.wine, entry.vintage)}
      subtitle={wineSubtitle(entry)}
      thumb={photo}
      type={entry.type}
      onClick={onClick}
      meta={
        <>
          {stars !== null ? <Stars value={stars} size="sm" /> : <span className="text-primary">{t('Not tasted yet')}</span>}
          {[producerNote(entry.wine, entry.producer), entry.place, new Date(entry.date).toLocaleDateString(locale)]
            .filter(Boolean)
            .map((part) => (
              <span key={part}>· {part}</span>
            ))}
        </>
      }
      aside={aside}
    />
  )
}

interface PalateProps {
  journal: JournalData
  photos: Photos
  bottles: Bottle[]
  friendJournals: FriendJournal[]
  canShare: boolean
  profile: Profile
  onSave: (journal: JournalData) => void
  onSavePhoto: (entryId: string, dataUrl: string | null) => void
  onSaveProfile: (profile: Profile) => void
  onSelectBottle: (bottleId: string) => void
}

type PalateTab = 'rated' | 'sommelier' | 'friends'

// My palate: what the person has drunk and thought of it, at home or out, plus
// what they told the AI sommelier. Where the sommelier learns about them, and
// where they see their own taste take shape.
export function PalatePage({ journal, photos, bottles, friendJournals, canShare, profile, onSave, onSavePhoto, onSaveProfile, onSelectBottle }: PalateProps) {
  const [editing, setEditing] = useState<Tasting | null>(null)
  const [tab, setTab] = useState<PalateTab>('rated')
  const rated = ratedWines(bottles, journal.entries)
  const feedback = profile.feedback ?? []

  const save = (entry: Tasting, photo: string | null | undefined) => {
    onSave({ ...journal, entries: journal.entries.map((e) => (e.id === entry.id ? entry : e)) })
    if (photo !== undefined) onSavePhoto(entry.id, photo)
    setEditing(null)
  }
  const addFriend = () => {
    const email = window.prompt(t('Google account email of the friend who can read your journal'))?.trim().toLowerCase()
    if (email && !journal.friends.includes(email)) onSave({ ...journal, friends: [...journal.friends, email] })
  }

  return (
    <section aria-labelledby="palate" className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <h2 id="palate" className="sb-title text-xl">
          {t('My palate')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('Every wine you rate, at home or out, and what you tell the sommelier. It learns your taste here, and you see it evolve.')}
        </p>
      </div>

      <PalateSummary rated={rated} profile={profile} onSave={onSaveProfile} />

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1" role="group">
        <FilterChip active={tab === 'rated'} onClick={() => setTab('rated')}>
          {t('Wines I rated')} <span className="tabular-nums text-muted-foreground">{rated.length}</span>
        </FilterChip>
        <FilterChip active={tab === 'sommelier'} onClick={() => setTab('sommelier')}>
          {t('Sommelier feedback')} <span className="tabular-nums text-muted-foreground">{feedback.length}</span>
        </FilterChip>
        {canShare && (
          <FilterChip active={tab === 'friends'} onClick={() => setTab('friends')}>
            {t('Friends')} <span className="tabular-nums text-muted-foreground">{friendJournals.length}</span>
          </FilterChip>
        )}
      </div>

      {tab === 'rated' && (
        <ul className="flex flex-col">
          {rated.length === 0 && (
            <li className="py-12 text-center text-sm text-muted-foreground">
              {t('Nothing rated yet. Use + to add a wine you drank, or open a bottle from your cellar.')}
            </li>
          )}
          {rated.map((r) => {
            const entry = journal.entries.find((e) => e.id === r.key)
            if (entry) {
              return (
                <li key={r.key}>
                  <EntryCard entry={entry} photo={photos[entry.id]} onClick={() => setEditing(entry)} />
                </li>
              )
            }
            const bottle = bottles.find((b) => b.id === r.bottleId)
            return (
              <li key={r.key}>
                <WineCard
                  title={wineTitle(bottle?.name ?? r.wine, bottle?.vintage)}
                  subtitle={bottle ? wineSubtitle(bottle) : undefined}
                  thumb={bottle?.thumb}
                  type={bottle?.type ?? 'Red'}
                  onClick={() => r.bottleId && onSelectBottle(r.bottleId)}
                  meta={
                    <>
                      <Stars value={r.stars} size="sm" />
                      <span>· {t('From your cellar')}</span>
                      <span>· {new Date(r.date).toLocaleDateString(locale)}</span>
                    </>
                  }
                />
              </li>
            )
          })}
        </ul>
      )}

      {tab === 'sommelier' && (
        <ul className="flex flex-col divide-y border-y">
          {feedback.length === 0 && (
            <li className="py-12 text-center text-sm text-muted-foreground">
              {t('After each answer from the AI Sommelier, tell it whether it helped. That feedback shows here and shapes its next answers.')}
            </li>
          )}
          {feedback.map((f) => (
            <li key={f.date} className="flex items-start gap-3 py-4">
              {f.helpful ? (
                <ThumbsUp className="mt-0.5 size-4 shrink-0 text-status-ready" aria-hidden="true" />
              ) : (
                <ThumbsDown className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="sb-title text-[15px] leading-tight">{f.topPick || t('No pick')}</span>
                <span className="text-[13.5px] text-muted-foreground">{f.question}</span>
                {f.note && <span className="text-sm">“{f.note}”</span>}
                <span className="text-[11px] uppercase tracking-[0.04em] text-muted-foreground">{new Date(f.date).toLocaleDateString(locale)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'friends' && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-muted-foreground">
            {t('Friends you add can read your journal, not change it. You see theirs once they add you too. Your palate stays private.')}
          </p>
          <Button variant="outline" onClick={addFriend} className="self-center">
            {t('Add a friend')}
          </Button>
          {friendJournals.map(({ email, journal: theirs, photos: theirPhotos }) => (
            <div key={email} className="flex flex-col gap-2 border-t pt-5">
              <div className="flex items-baseline justify-between gap-3">
                <SectionTitle>{email}</SectionTitle>
                <button
                  type="button"
                  onClick={() => onSave({ ...journal, friends: journal.friends.filter((f) => f !== email) })}
                  className="text-xs text-muted-foreground underline underline-offset-4"
                >
                  {t('Stop sharing')}
                </button>
              </div>
              {theirs === null ? (
                <p className="text-sm text-muted-foreground">{t('They can read your journal. Theirs shows here once they add you.')}</p>
              ) : theirs.entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('No wines in their journal yet.')}</p>
              ) : (
                <ul className="flex flex-col">
                  {theirs.entries.map((e) => (
                    <li key={e.id}>
                      <EntryCard entry={e} photo={theirPhotos[e.id]} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      <Sheet open={editing !== null} onClose={() => setEditing(null)}>
        {editing !== null && <JournalForm key={editing.id} entry={editing} photo={photos[editing.id]} onSave={save} />}
      </Sheet>
    </section>
  )
}

interface BuyProps {
  journal: JournalData
  photos: Photos
  profile: Profile
  onSave: (journal: JournalData) => void
  onSavePhoto: (entryId: string, dataUrl: string | null) => void
  onSaveProfile: (profile: Profile) => void
  // Bought it: the wine moves into a cellar.
  onBought: (entry: Tasting) => void
}

const NO_RULES: BuyingRules = { monthlyBudget: null, rules: '' }

// To buy: every wine saved for later, and the person's rules for a good deal.
// This list is what a future buying agent will work from.
export function BuyPage({ journal, photos, profile, onSave, onSavePhoto, onSaveProfile, onBought }: BuyProps) {
  const [editing, setEditing] = useState<Tasting | 'new' | null>(null)
  const rules = profile.buying ?? NO_RULES
  const [budget, setBudget] = useState(rules.monthlyBudget === null ? '' : `${rules.monthlyBudget}`)
  const [text, setText] = useState(rules.rules)
  const list = journal.entries.filter((e) => e.wantToBuy)

  const saveRules = () => {
    const next = { monthlyBudget: numberOrNull(budget), rules: text.trim() }
    if (next.monthlyBudget !== rules.monthlyBudget || next.rules !== rules.rules) onSaveProfile({ ...profile, buying: next })
  }
  const save = (entry: Tasting, photo: string | null | undefined) => {
    const exists = journal.entries.some((e) => e.id === entry.id)
    onSave({ ...journal, entries: exists ? journal.entries.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...journal.entries] })
    if (photo !== undefined) onSavePhoto(entry.id, photo)
    setEditing(null)
  }

  return (
    <section aria-labelledby="buy" className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <h2 id="buy" className="sb-title text-xl">
          {t('To buy')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('Wines you want for your cellar. Later, a buying agent will watch the weekly promotions for these and order the good deals within your budget.')}
        </p>
        <Button className="h-11 px-6" onClick={() => setEditing('new')}>
          <Camera aria-hidden="true" />
          {t('Snap a wine to buy')}
        </Button>
      </div>

      <section className="flex flex-col gap-4 border-y py-6">
        <SectionTitle>{t('What a good deal is for me')}</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <Field label={t('Monthly budget (€)')} inputMode="decimal" placeholder="50" value={budget} onChange={setBudget} onBlur={saveRules} />
          <label className="flex flex-col gap-1.5">
            <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{t('My rules')}</span>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={saveRules}
              placeholder={t('At least 25% off the Garrafeira Nacional price. Mostly Douro and Dão reds to age. If nothing is worth it this month, keep the budget for something special.')}
              className="border border-input bg-transparent p-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:border-primary"
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">{t('Private. Saved when you leave the box.')}</p>
      </section>

      <ul className="flex flex-col">
        {list.length === 0 && <li className="py-12 text-center text-sm text-muted-foreground">{t('Nothing saved to buy yet.')}</li>}
        {list.map((e) => (
          <li key={e.id}>
            <EntryCard
              entry={e}
              photo={photos[e.id]}
              onClick={() => setEditing(e)}
              aside={
                <>
                  {e.price ? <span>€{e.price}</span> : null}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(ev) => {
                      ev.stopPropagation()
                      onBought(e)
                    }}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter') {
                        ev.stopPropagation()
                        onBought(e)
                      }
                    }}
                    className="rounded-full border px-2.5 py-1 text-xs hover:border-foreground/40"
                  >
                    {t('Bought')}
                  </span>
                </>
              }
            />
          </li>
        ))}
      </ul>

      <Sheet open={editing !== null} onClose={() => setEditing(null)}>
        {editing !== null && (
          <JournalForm
            key={editing === 'new' ? 'new' : editing.id}
            entry={editing === 'new' ? null : editing}
            photo={editing === 'new' ? undefined : photos[editing.id]}
            toBuy
            onSave={save}
          />
        )}
      </Sheet>
    </section>
  )
}
