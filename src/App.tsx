import { useEffect, useMemo, useState } from 'react'
import type { ComponentProps, FormEvent, ReactNode } from 'react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { Plus, Search } from 'lucide-react'
import { BatchAdd } from './components/BatchAdd'
import { BottleForm } from './components/BottleForm'
import { BuyPage, JournalForm, PalatePage } from './components/Journal'
import { Sommelier } from './components/Sommelier'
import { WineDetail } from './components/WineDetail'
import { Button, Field, SectionTitle, Sheet, SheetHeader, ThemeToggle, cn } from './components/ui'
import { CellarSummary, FilterChip, ReadyToDrink, TimelineView, WineList } from './components/views'
import { aiEnabled } from './lib/ai'
import { auth, firebaseEnabled } from './lib/firebase'
import { SHOWCASE_CELLAR, showcaseBottles } from './lib/showcase'
import { useFirebaseStore, useLocalStore } from './lib/store'
import type { Role, Store } from './lib/store'
import { STATUS_ORDER, drinkingWindow } from './lib/windows'
import type { WindowStatus } from './lib/windows'
import type { Bottle, Cellar, Tasting } from './types'
import { WINE_TYPES } from './types'
import { lang, setLang, t } from './lib/i18n'

const DEFAULT_TITLE = 'CAVE SOBRI'

// A link shared to the app from another app (Android's Share menu), such as the
// menu page a restaurant's QR code opened. Read once, then cleared from the address.
const SHARED_LINK = (() => {
  const params = new URLSearchParams(window.location.search)
  const found = [params.get('url'), params.get('text'), params.get('title')]
    .map((v) => v?.match(/https?:\/\/\S+/)?.[0])
    .find(Boolean)
  if (params.has('url') || params.has('text')) window.history.replaceState(null, '', '/')
  return found
})()

function Brand({ title = DEFAULT_TITLE }: { title?: string }) {
  return <h1 className="text-center font-serif text-2xl font-light tracking-[0.35em] md:text-3xl">{title}</h1>
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
      <Brand />
      {children}
    </main>
  )
}

export default function App() {
  return firebaseEnabled ? <SharedApp /> : <LocalApp />
}

function LocalApp() {
  return <CellarApp store={useLocalStore()} />
}

function SharedApp() {
  // undefined while Firebase is still working out who is signed in.
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => onAuthStateChanged(auth!, setUser), [])

  if (user === undefined) return <Centered>{t('Loading…')}</Centered>
  if (user === null || !user.email) {
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">{t('Sign in to see your cellars and the ones shared with you.')}</p>
        <Button className="h-11 px-6" onClick={() => void signInWithPopup(auth!, new GoogleAuthProvider())}>
          {t('Sign in with Google')}
        </Button>
      </Centered>
    )
  }
  return <SignedInApp email={user.email} />
}

function SignedInApp({ email }: { email: string }) {
  const store = useFirebaseStore(email)
  if (!store.ready) {
    return (
      <Centered>
        <p className={cn('text-sm', store.error ? 'text-destructive' : 'text-muted-foreground')}>
          {store.error ? `${t('Problem')} ${store.error}` : t('Loading your cellar…')}
        </p>
        <Account email={email} />
      </Centered>
    )
  }
  return <CellarApp store={store} account={email} />
}

function Account({ email }: { email: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      {email} ·{' '}
      <button type="button" className="underline underline-offset-4" onClick={() => void signOut(auth!)}>
        {t('Sign out')}
      </button>
    </p>
  )
}

type View = 'cellar' | 'sommelier' | 'palate' | 'buy'
const VIEWS: { id: View; label: string }[] = [
  { id: 'cellar', label: t('Cellar') },
  { id: 'sommelier', label: t('AI Sommelier') },
  { id: 'palate', label: t('My palate') },
  { id: 'buy', label: t('Buy') },
]

// Accents and case do not matter when searching: "dao" finds "Dão".
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// The cellar picker's first choice: all of the person's own cellars together.
const MINE = 'mine'

type Layout = 'list' | 'timeline'
const LAYOUTS: { id: Layout; label: string }[] = [
  { id: 'list', label: t('List') },
  { id: 'timeline', label: t('Timeline') },
]

type Panel =
  | { kind: 'add' }
  | { kind: 'detail'; id: string }
  | { kind: 'form'; bottle: Bottle | null }
  | { kind: 'tasting' }
  | { kind: 'batch' }
  | { kind: 'share'; cellarId: string }
  | null

// The one way to add a wine: it either goes in a cellar or in the journal.
function AddChooser({ onCellar, onBatch, onJournal }: { onCellar: () => void; onBatch?: () => void; onJournal: () => void }) {
  const options = [
    { label: t('I have this bottle'), hint: t('Add it to a cellar, to track it and know when to drink it.'), go: onCellar },
    ...(onBatch
      ? [{ label: t('Several bottles at once'), hint: t('Line up a few bottles, labels to the camera, and take one photo. Quicker for a big batch.'), go: onBatch }]
      : []),
    { label: t('I drank it, or want to'), hint: t('Rate it, or save it for later. It goes in your journal and shapes your palate.'), go: onJournal },
  ]
  return (
    <div className="flex flex-col">
      <SheetHeader eyebrow="Adicionar" title={t('Add a wine')}>
        {t('Both start the same way: snap the label, or type it in.')}
      </SheetHeader>
      <div className="flex flex-col gap-3 p-6">
        {options.map((o) => (
          <button
            key={o.label}
            type="button"
            onClick={o.go}
            className="flex flex-col gap-1 rounded-md border p-5 text-left transition-colors hover:border-foreground/40 hover:bg-accent"
          >
            <span className="text-lg font-medium">{o.label}</span>
            <span className="text-sm text-muted-foreground">{o.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Chip({ active, className, ...props }: ComponentProps<'button'> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm transition-colors',
        active ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
        className,
      )}
      {...props}
    />
  )
}

function ShareForm({ cellar, account, store }: { cellar: Cellar; account?: string; store: Store }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('view')
  const people = [
    ...(cellar.members ?? []).map((m) => ({ email: m, role: t('Can edit') })),
    ...(cellar.viewers ?? []).map((v) => ({ email: v, role: t('Can view') })),
  ].filter((p) => p.email !== account)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    store.shareCellar!(cellar.id, email, role)
    setEmail('')
  }

  return (
    <form onSubmit={submit} className="flex flex-col">
      <SheetHeader eyebrow="Partilhar" title={t('Share {name}', { name: cellar.name })}>
        {t('They sign in with that Google account and the cellar appears in their app, next to their own.')}
      </SheetHeader>
      <section className="flex flex-col gap-4 border-b p-6">
        <Field label={t('Their Google email')} type="email" value={email} onChange={setEmail} required />
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Can edit')}>
          {(
            [
              ['view', t('Can view'), t('Look only')],
              ['edit', t('Can edit'), t('Add, open, change')],
            ] as [Role, string, string][]
          ).map(([id, label, hint]) => (
            <button
              key={id}
              type="button"
              aria-pressed={role === id}
              onClick={() => setRole(id)}
              className={cn(
                'flex flex-col gap-0.5 rounded-md border p-3 text-left text-sm transition-colors',
                role === id ? 'border-foreground bg-foreground text-background' : 'border-border hover:border-foreground/40',
              )}
            >
              {label}
              <span className={cn('text-xs', role === id ? 'text-background/70' : 'text-muted-foreground')}>{hint}</span>
            </button>
          ))}
        </div>
        <Button type="submit" className="h-11">
          {t('Share')}
        </Button>
      </section>
      {people.length > 0 && (
        <section className="flex flex-col gap-3 p-6">
          <SectionTitle>{t('Shared with')}</SectionTitle>
          <ul className="flex flex-col divide-y border-y text-sm">
            {people.map((p) => (
              <li key={p.email} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {p.email} <span className="text-muted-foreground">· {p.role}</span>
                </span>
                <button
                  type="button"
                  onClick={() => store.unshareCellar!(cellar.id, p.email)}
                  className="shrink-0 text-xs text-muted-foreground underline underline-offset-4"
                >
                  {t('Remove')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  )
}

function CellarApp({ store, account }: { store: Store; account?: string }) {
  const { data, profile } = store
  const [view, setView] = useState<View>(SHARED_LINK ? 'sommelier' : 'cellar')
  const [layout, setLayout] = useState<Layout>('list')
  const [status, setStatus] = useState<WindowStatus | null>(null)
  // Which cellar is shown: all of the person's own, or one of theirs or one shared with them.
  const [cellarId, setCellarId] = useState(MINE)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<string>('')
  const [panel, setPanel] = useState<Panel>(null)
  const title = profile.title?.trim() || DEFAULT_TITLE

  // The name saved on a phone's home screen is the page title when it is added.
  useEffect(() => {
    document.title = title.replace(/\b(\p{L})(\p{L}*)/gu, (_, a: string, b: string) => a + b.toLowerCase())
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', document.title)
  }, [title])

  const editableCellars = data.cellars.filter((c) => store.canEdit(c.id))
  const myBottles = data.bottles.filter((b) => store.canEdit(b.cellarId))
  // A cellar that has since been deleted falls back to all of the person's own.
  const selected = data.cellars.find((c) => c.id === cellarId)
  const selectedEditable = selected !== undefined && store.canEdit(selected.id)
  const inCellar = useMemo(
    () => data.bottles.filter((b) => (selected ? b.cellarId === selected.id : store.canEdit(b.cellarId))),
    [data.bottles, selected, store],
  )
  const searching = query.trim() !== '' || type !== ''
  const visible = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    const rank = (b: Bottle) => STATUS_ORDER.indexOf(drinkingWindow(b).status)
    const until = (b: Bottle) => drinkingWindow(b).dates?.drinkUntil ?? Infinity
    return inCellar
      .filter((b) => status === null || drinkingWindow(b).status === status)
      .filter((b) => type === '' || b.type === type)
      .filter((b) => {
        const text = plain([b.name, b.producer, b.region, t(b.region), b.grapes, b.vintage, t(b.type), b.location].join(' '))
        return words.every((w) => text.includes(w))
      })
      .sort((a, b) => rank(a) - rank(b) || until(a) - until(b))
  }, [inCellar, status, type, query])
  const typesHere = WINE_TYPES.filter((w) => inCellar.some((b) => b.type === w))
  const cellarName = (b: Bottle) => t(data.cellars.find((c) => c.id === b.cellarId)?.name ?? '')
  const cellarView = view === 'cellar'
  const detail = panel?.kind === 'detail' ? data.bottles.find((b) => b.id === panel.id) : undefined
  const sharing = panel?.kind === 'share' ? data.cellars.find((c) => c.id === panel.cellarId) : undefined
  const select = (b: Bottle) => setPanel({ kind: 'detail', id: b.id })

  // To buy and the cellar meet here: a recommended wine goes on the list, a bought one into a cellar.
  const saveTasting = (entry: Tasting, photo: string | null | undefined) => {
    store.saveJournal({ ...store.journal, entries: [entry, ...store.journal.entries.filter((e) => e.id !== entry.id)] })
    if (photo !== undefined) store.savePhoto(entry.id, photo)
  }
  const saveToBuy = (wine: string, price: string) =>
    saveTasting(
      {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        wine,
        type: 'Red',
        region: 'Douro',
        tags: [],
        note: t('Suggested by the AI Sommelier'),
        stars: null,
        price: Number(price.replace(/[^\d.,]/g, '').replace(',', '.')) || null,
        wantToBuy: true,
      },
      undefined,
    )
  const bought = (entry: Tasting) => {
    const target = selectedEditable ? selected : editableCellars[0]
    const bottle: Bottle = {
      id: crypto.randomUUID(),
      cellarId: target.id,
      producer: entry.producer ?? '',
      name: entry.wine,
      vintage: entry.vintage ?? null,
      type: entry.type,
      region: entry.region,
      tier: 'Everyday',
      quantity: 1,
      priceToday: entry.price ?? null,
      pricePaid: entry.price ?? null,
      location: '',
      notes: entry.note,
      openings: [],
      addedAt: new Date().toISOString(),
      window: null,
      label: null,
      structure: entry.structure ?? null,
      thumb: store.photos[entry.id] ?? null,
    }
    store.putBottle(bottle)
    store.saveJournal({ ...store.journal, entries: store.journal.entries.map((e) => (e.id === entry.id ? { ...e, wantToBuy: false } : e)) })
    setView('cellar')
    setCellarId(target.id)
    setPanel({ kind: 'detail', id: bottle.id })
  }

  const addCellar = () => {
    const name = window.prompt(t('Name of the new cellar'))?.trim()
    if (name) store.addCellar(name)
  }
  const removeCellar = () => {
    const count = data.bottles.filter((b) => b.cellarId === selected!.id).length
    const others = (selected!.members?.length ?? 1) + (selected!.viewers?.length ?? 0) > 1
    const note = others ? t(' It will disappear for everyone it is shared with.') : ''
    if (window.confirm(t('Delete the cellar "{name}" and its {count} wines? This cannot be undone.{note}', { name: selected!.name, count, note }))) {
      store.deleteCellar(selected!.id)
    }
  }
  const rename = () => {
    const next = window.prompt(t('Name at the top of your app, for example CAVE MARIA'), title)?.trim()
    if (next !== undefined) store.saveProfile({ ...profile, title: next.toUpperCase() })
  }

  return (
    <div className="min-h-dvh">
      <header>
        <div className="mx-auto grid h-24 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-5">
          <div className="flex justify-start">
            <ThemeToggle />
          </div>
          <Brand title={title} />
          <div className="flex justify-end">
            <Button onClick={() => setPanel({ kind: 'add' })}>
              <Plus aria-hidden="true" />
              <span className="hidden sm:inline">{t('Add a wine')}</span>
              <span className="sr-only sm:hidden">{t('Add a wine')}</span>
            </Button>
          </div>
        </div>
        <nav aria-label="Views" className="border-y">
          <div className="mx-auto flex max-w-6xl justify-between gap-3 overflow-x-auto px-4 sm:justify-center sm:gap-8">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                aria-current={view === v.id ? 'page' : undefined}
                className={cn(
                  '-mb-px h-12 shrink-0 border-b-2 text-sm transition-colors',
                  view === v.id
                    ? 'border-foreground font-normal text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-10">
        {store.error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {t('Problem')} {store.error}
          </p>
        )}

        {view === 'palate' && (
          <PalatePage
            journal={store.journal}
            photos={store.photos}
            bottles={myBottles}
            friendJournals={store.friendJournals}
            canShare={firebaseEnabled}
            profile={profile}
            onSave={store.saveJournal}
            onSavePhoto={store.savePhoto}
            onSaveProfile={store.saveProfile}
            onSelectBottle={(id) => setPanel({ kind: 'detail', id })}
          />
        )}

        {view === 'buy' && (
          <BuyPage
            journal={store.journal}
            photos={store.photos}
            profile={profile}
            onSave={store.saveJournal}
            onSavePhoto={store.savePhoto}
            onSaveProfile={store.saveProfile}
            onBought={bought}
          />
        )}

        {/* The sommelier draws on the person's own cellars, not on cellars friends share to look at. */}
        {view === 'sommelier' && (
          <Sommelier
            bottles={myBottles}
            rated={myBottles}
            journal={store.journal.entries}
            profile={profile}
            sharedLink={SHARED_LINK}
            onSelect={select}
            onSaveToBuy={saveToBuy}
            onFeedback={(f) => store.saveProfile({ ...profile, feedback: [f, ...(profile.feedback ?? [])].slice(0, 50) })}
          />
        )}

        {cellarView && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <select
                aria-label={t('Cellar')}
                value={selected ? selected.id : MINE}
                onChange={(e) => {
                  setCellarId(e.target.value)
                  setStatus(null)
                }}
                className="sb-title h-11 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm outline-none focus-visible:border-foreground"
              >
                <option value={MINE}>
                  {t('All my cellars')} · {myBottles.reduce((n, b) => n + b.quantity, 0)}
                </option>
                {editableCellars.length > 1 && (
                  <optgroup label={t('My cellars')}>
                    {editableCellars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {t(c.name)} · {data.bottles.filter((b) => b.cellarId === c.id).reduce((n, b) => n + b.quantity, 0)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {data.cellars.some((c) => !store.canEdit(c.id)) && (
                  <optgroup label={t('Shared with me')}>
                    {data.cellars
                      .filter((c) => !store.canEdit(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {t(c.name)}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
              <Button variant="outline" className="h-11" onClick={addCellar} aria-label={t('New cellar')}>
                <Plus aria-hidden="true" />
                <span className="hidden sm:inline">{t('New cellar')}</span>
              </Button>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Search: wine, producer, region, grape, year')}
                className="h-11 w-full rounded-md border bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground"
              />
            </label>
            {typesHere.length > 1 && (
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('Type')}>
                <FilterChip active={type === ''} onClick={() => setType('')}>
                  {t('All types')}
                </FilterChip>
                {typesHere.map((w) => (
                  <FilterChip key={w} active={type === w} onClick={() => setType(type === w ? '' : w)}>
                    {t(w)}
                  </FilterChip>
                ))}
              </div>
            )}
            {selected && (
              <div className="flex flex-wrap items-center gap-1 text-sm">
                {selectedEditable ? (
                  <>
                    {store.shareCellar && (
                      <Button variant="ghost" className="h-8" onClick={() => setPanel({ kind: 'share', cellarId: selected.id })}>
                        {t('Share')}
                      </Button>
                    )}
                    {editableCellars.length > 1 && (
                      <Button variant="danger" className="h-8" onClick={removeCellar}>
                        {t('Delete cellar')}
                      </Button>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">{t('Shared with you to look at. You cannot change it.')}</p>
                )}
              </div>
            )}
            {!data.cellars.some((c) => c.name === SHOWCASE_CELLAR) && (
              <button
                type="button"
                onClick={() => store.addCellar(SHOWCASE_CELLAR, showcaseBottles())}
                className="self-start text-xs text-muted-foreground underline underline-offset-4"
              >
                {t('Add showcase wines')}
              </button>
            )}
          </div>
        )}

        {cellarView && <CellarSummary bottles={inCellar} activeStatus={status} onStatusChange={setStatus} />}

        {cellarView && !searching && status === null && <ReadyToDrink bottles={inCellar} onSelect={select} />}

        <section aria-labelledby="bottles" className={cn('flex flex-col gap-5 border-t pt-8', !cellarView && 'hidden')}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="bottles" className="sb-title text-xl">
              {status ? t(status) : searching ? t('Results') : t(layout === 'list' ? 'All wines' : 'Drinking timeline')}
            </h2>
            <div className="flex items-center gap-4">
              <span className="text-xs uppercase tracking-widest text-muted-foreground">
                {visible.length} {t(visible.length === 1 ? 'wine' : 'wines')}
              </span>
              <div className="flex gap-1" role="group" aria-label="Layout">
                {LAYOUTS.map((l) => (
                  <Chip key={l.id} active={layout === l.id} className="h-8" onClick={() => setLayout(l.id)}>
                    {l.label}
                  </Chip>
                ))}
              </div>
            </div>
          </div>

          {layout === 'list' ? (
            <WineList bottles={visible} onSelect={select} cellarOf={!selected && editableCellars.length > 1 ? cellarName : undefined} />
          ) : (
            <TimelineView bottles={visible} onSelect={select} />
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-cork/45" aria-hidden="true" />
              {t('Drinking window')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-5 bg-status-peak" aria-hidden="true" />
              {t('Peak')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-0.5 bg-foreground" aria-hidden="true" />
              {t('Today')}
            </span>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-5 py-10 text-center">
          <span className="font-normal">SOBRI</span>
          <span className="text-xs text-muted-foreground">{t('Sealed with Portuguese cork · Porto')}</span>
          <button type="button" onClick={rename} className="text-xs text-muted-foreground underline underline-offset-4">
            {t('Change the name at the top')}
          </button>
          <span className="flex gap-3 text-xs text-muted-foreground">
            {(['pt', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => l !== lang && setLang(l)}
                className={cn('underline-offset-4', l === lang ? 'text-foreground' : 'underline')}
              >
                {l === 'pt' ? 'Português' : 'English'}
              </button>
            ))}
          </span>
          {account && <Account email={account} />}
        </div>
      </footer>

      <Sheet open={panel !== null} onClose={() => setPanel(null)}>
        {detail && (
          <WineDetail
            key={detail.id}
            bottle={detail}
            cellarName={t(data.cellars.find((c) => c.id === detail.cellarId)?.name ?? '')}
            readOnly={!store.canEdit(detail.cellarId)}
            onChange={store.putBottle}
            onEdit={() => setPanel({ kind: 'form', bottle: detail })}
            onDelete={() => {
              store.deleteBottle(detail)
              setPanel(null)
            }}
          />
        )}
        {panel?.kind === 'form' && (
          <BottleForm
            bottle={panel.bottle}
            cellars={editableCellars}
            defaultCellarId={selectedEditable ? selected.id : editableCellars[0].id}
            onSave={(bottle) => {
              store.putBottle(bottle)
              setStatus(null)
              setPanel({ kind: 'detail', id: bottle.id })
            }}
          />
        )}
        {sharing && <ShareForm cellar={sharing} account={account} store={store} />}
        {panel?.kind === 'add' && (
          <AddChooser
            onCellar={() => setPanel({ kind: 'form', bottle: null })}
            onBatch={aiEnabled ? () => setPanel({ kind: 'batch' }) : undefined}
            onJournal={() => setPanel({ kind: 'tasting' })}
          />
        )}
        {panel?.kind === 'batch' && (
          <BatchAdd
            cellars={editableCellars}
            defaultCellarId={selectedEditable ? selected.id : editableCellars[0].id}
            onAdd={(bottles, cellarId) => {
              bottles.forEach(store.putBottle)
              setCellarId(cellarId)
              setStatus(null)
              setPanel(null)
              setView('cellar')
            }}
          />
        )}
        {panel?.kind === 'tasting' && (
          <JournalForm
            entry={null}
            onSave={(entry, photo) => {
              saveTasting(entry, photo)
              setPanel(null)
              setView(entry.stars ? 'palate' : 'buy')
            }}
          />
        )}
      </Sheet>
    </div>
  )
}
