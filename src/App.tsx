import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { Camera, ChevronLeft, LogOut, Plus, UserPlus, Search, ShoppingBag, Sparkles, Star, UserRound, Wine } from 'lucide-react'
import { BatchAdd } from './components/BatchAdd'
import { BottleForm } from './components/BottleForm'
import { BuyPage, JournalForm, PalatePage } from './components/Journal'
import { Sommelier } from './components/Sommelier'
import { WineDetail } from './components/WineDetail'
import { Button, Field, SectionTitle, Sheet, SheetHeader, ThemeToggle, cn } from './components/ui'
import { CellarDetails, CellarGrid, ComingUp, FilterChip, OpenFirst, Segmented, TimelineView, WineList } from './components/views'
import type { Profile } from './types'
import { StatusDot } from './components/status'
import { aiEnabled } from './lib/ai'
import { auth, firebaseEnabled } from './lib/firebase'
import { cellarValue, euros } from './lib/price'
import { SHOWCASE_CELLAR, showcaseBottles } from './lib/showcase'
import { useFirebaseStore, useLocalStore } from './lib/store'
import type { Role, Store } from './lib/store'
import { STATUS_ORDER, drinkingWindow, setWindowContext } from './lib/windows'
import type { WindowStatus } from './lib/windows'
import type { Bottle, Cellar, Storage, Tasting } from './types'
import { STORAGES, WINE_TYPES } from './types'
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
// The bottom bar: two tabs, the add button in the middle, two tabs.
const VIEWS: { id: View; label: string; icon: typeof Wine }[] = [
  { id: 'cellar', label: t('Cellar'), icon: Wine },
  { id: 'sommelier', label: t('AI Sommelier'), icon: Sparkles },
  { id: 'palate', label: t('My palate'), icon: Star },
  { id: 'buy', label: t('Buy'), icon: ShoppingBag },
]

// Accents and case do not matter when searching: "dao" finds "Dão".
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// No cellar opened: the home page.
const MINE = 'mine'
const cellarView_ = (view: View) => view === 'cellar'

type Panel =
  | { kind: 'add' }
  | { kind: 'detail'; id: string }
  | { kind: 'form'; bottle: Bottle | null }
  | { kind: 'tasting' }
  | { kind: 'batch' }
  | { kind: 'share'; cellarId: string }
  | { kind: 'newCellar' }
  | { kind: 'settings' }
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

// A cellar is a place: a rack at home, a wine fridge, a family member's cellar.
function NewCellarForm({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="flex flex-col"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onCreate(name.trim())
      }}
    >
      <SheetHeader eyebrow={t('Cellar')} title={t('New cellar')}>
        {t('A rack at home, a wine fridge, a family cellar. Each one can be shared on its own.')}
      </SheetHeader>
      <section className="flex flex-col gap-4 p-6">
        <Field label={t('Name of the new cellar')} value={name} onChange={setName} required autoFocus />
        <Button type="submit" className="h-11">
          {t('Create')}
        </Button>
      </section>
    </form>
  )
}

// Account and app settings, in one sheet instead of a website-style footer.
function Settings({
  account,
  profile,
  title,
  showcase,
  onSaveProfile,
  onShowcase,
  onDeleteData,
}: {
  account?: string
  profile: Profile
  title: string
  showcase: boolean
  onSaveProfile: (profile: Profile) => void
  onShowcase: () => void
  onDeleteData: () => Promise<void>
}) {
  const [deleting, setDeleting] = useState<'idle' | 'busy' | string>('idle')
  const deleteData = () => {
    const what = account
      ? t('This deletes your taste profile, your journal and its photos, and your Google sign-in to this app. Cellars you own pass to the next person who edits them, or are deleted with their wines if nobody else does. You leave cellars shared with you.')
      : t('This deletes every cellar, wine, journal entry and photo saved on this device.')
    if (!window.confirm(what)) return
    if (!window.confirm(t('Delete it all now? This cannot be undone.'))) return
    setDeleting('busy')
    onDeleteData().catch((e: Error) => setDeleting(e.message))
  }
  const [name, setName] = useState(title)
  const changed = name.trim().toUpperCase() !== title
  return (
    <div className="flex flex-col">
      <SheetHeader eyebrow={t('Settings')} title={account ?? t('This device')}>
        {account ? t('Signed in with Google') : t('Saved on this device only')}
      </SheetHeader>

      <section className="flex flex-col gap-3 border-b p-6">
        <SectionTitle>{t('Name at the top')}</SectionTitle>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onSaveProfile({ ...profile, title: name.trim().toUpperCase() })
          }}
        >
          <Field label={t('For example CAVE MARIA')} value={name} onChange={setName} className="flex-1" />
          <Button type="submit" variant="outline" className="h-10" disabled={!changed}>
            {t('Save')}
          </Button>
        </form>
      </section>

      <section className="flex items-center justify-between gap-4 border-b p-6">
        <SectionTitle>{t('Language')}</SectionTitle>
        <Segmented
          label={t('Language')}
          value={lang}
          onChange={(l) => l !== lang && setLang(l)}
          options={[
            { id: 'pt', label: 'Português' },
            { id: 'en', label: 'English' },
          ]}
        />
      </section>

      <section className="flex items-center justify-between gap-4 border-b p-6">
        <SectionTitle>{t('Light or dark')}</SectionTitle>
        <ThemeToggle />
      </section>

      {showcase && (
        <section className="flex items-center justify-between gap-4 border-b p-6">
          <div className="flex flex-col gap-1">
            <SectionTitle>{t('Showcase wines')}</SectionTitle>
            <span className="text-xs text-muted-foreground">{t('Ten sample wines in their own cellar, to try the app.')}</span>
          </div>
          <Button variant="outline" className="h-9" onClick={onShowcase}>
            {t('Add')}
          </Button>
        </section>
      )}

      <section className="flex flex-col gap-3 border-b p-6">
        <SectionTitle>{t('Your data')}</SectionTitle>
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
          {account ? (
            <>
              <li>{t('Your cellars and wines are seen only by the people you share each cellar with.')}</li>
              <li>{t('Your journal is seen only by the friends you add. They never see who else you added.')}</li>
              <li>{t('Your taste profile and what you tell the sommelier stay yours alone.')}</li>
              <li>{t("When you ask the sommelier or read a label, that question, your wines and taste, and the photo go to Google's Gemini AI to answer it. It runs in David's Firebase project.")}</li>
            </>
          ) : (
            <li>{t('Everything stays on this device. Nothing is sent anywhere unless you use the AI.')}</li>
          )}
        </ul>
        <Button variant="danger" className="h-8 self-start px-0 text-xs" onClick={deleteData} disabled={deleting === 'busy'}>
          {t(deleting === 'busy' ? 'Deleting…' : 'Delete my data')}
        </Button>
        {deleting !== 'idle' && deleting !== 'busy' && (
          <p role="alert" className="text-xs text-destructive">
            {t('Could not delete everything: {error}', { error: deleting })}
          </p>
        )}
      </section>

      {account && auth && (
        <section className="p-6">
          <Button variant="outline" className="w-full" onClick={() => void signOut(auth!)}>
            <LogOut aria-hidden="true" />
            {t('Sign out')}
          </Button>
        </section>
      )}

      <p className="flex flex-col items-center gap-0.5 px-6 pt-4 pb-8 text-center text-xs text-muted-foreground">
        <span className="tracking-[0.3em] text-foreground">SOBRI</span>
        {t('Sealed with Portuguese cork · Porto')}
      </p>
    </div>
  )
}

// How a cellar is kept: warmer storage closes its windows earlier.
function StorageChoice({ cellar, store }: { cellar: Cellar; store: Store }) {
  return (
    <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
      {t('Kept')}
      <select
        className="rounded-md border bg-background px-2 py-1 text-xs text-foreground"
        value={cellar.storage ?? 'Cool and steady'}
        onChange={(e) => store.setStorage(cellar.id, e.target.value as Storage)}
      >
        {STORAGES.map((s) => (
          <option key={s} value={s}>
            {t(s)}
          </option>
        ))}
      </select>
    </label>
  )
}

function CellarApp({ store, account }: { store: Store; account?: string }) {
  const { data, profile } = store
  const [view, setView] = useState<View>(SHARED_LINK ? 'sommelier' : 'cellar')
  // 'auto' picks "At peak" when there is any, so the home page opens on what to drink now.
  const [statusChoice, setStatus] = useState<WindowStatus | null | 'auto'>('auto')
  const [layout, setLayout] = useState<'list' | 'timeline'>('list')
  // Which cellar is shown: all of the person's own, or one of theirs or one shared with them.
  const [cellarId, setCellarId] = useState(MINE)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<string>('')
  const [panel, setPanel] = useState<Panel>(null)
  const [sommelierOpened, setSommelierOpened] = useState(Boolean(SHARED_LINK))
  const title = profile.title?.trim() || DEFAULT_TITLE

  // The name saved on a phone's home screen is the page title when it is added.
  useEffect(() => {
    document.title = title.replace(/\b(\p{L})(\p{L}*)/gu, (_, a: string, b: string) => a + b.toLowerCase())
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', document.title)
  }, [title])

  // Windows learn from similar wines and from how each cellar is kept, so they need all of it.
  setWindowContext(data.bottles, data.cellars)
  const editableCellars = data.cellars.filter((c) => store.canEdit(c.id))
  const myBottles = data.bottles.filter((b) => store.canEdit(b.cellarId))
  // A cellar that has since been deleted falls back to all of the person's own.
  const selected = data.cellars.find((c) => c.id === cellarId)
  const selectedEditable = selected !== undefined && store.canEdit(selected.id)
  const several = data.cellars.length > 1
  const searching = query.trim() !== ''
  // With several cellars, the home page shows them as cards and a search covers them all.
  // With one, the home page is that cellar.
  const showGrid = cellarView_(view) && several && !selected && !searching
  const inCellar = useMemo(
    () => (selected ? data.bottles.filter((b) => b.cellarId === selected.id) : several ? data.bottles : myBottles),
    [data.bottles, selected, several, myBottles],
  )
  const scoped = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean)
    return inCellar
      .filter((b) => type === '' || b.type === type)
      .filter((b) => {
        const text = plain([b.name, b.producer, b.region, t(b.region), b.grapes, b.vintage, t(b.type), b.location].join(' '))
        return words.every((w) => text.includes(w))
      })
  }, [inCellar, type, query])
  const statusCounts = STATUS_ORDER.map((st) => ({
    status: st,
    n: scoped.filter((b) => drinkingWindow(b).status === st).reduce((n, b) => n + b.quantity, 0),
  })).filter(({ n }) => n > 0)
  const status =
    statusChoice === 'auto' ? (!searching && statusCounts.some((c) => c.status === 'At peak') ? 'At peak' : null) : statusChoice
  const visible = useMemo(() => {
    const until = (b: Bottle) => drinkingWindow(b).dates?.drinkUntil ?? Infinity
    const rank = (b: Bottle) => STATUS_ORDER.indexOf(drinkingWindow(b).status)
    return scoped
      .filter((b) => status === null || drinkingWindow(b).status === status)
      .sort((a, b) => rank(a) - rank(b) || until(a) - until(b))
  }, [scoped, status])
  const typesHere = WINE_TYPES.filter((w) => inCellar.some((b) => b.type === w))
  const cellarName = (b: Bottle) => t(data.cellars.find((c) => c.id === b.cellarId)?.name ?? '')
  const mine = cellarValue(myBottles)
  const here = cellarValue(inCellar)
  const openCellar = (id: string) => {
    setCellarId(id)
    setStatus('auto')
    setType('')
  }
  const cellarView = cellarView_(view)
  const detail = panel?.kind === 'detail' ? data.bottles.find((b) => b.id === panel.id) : undefined
  const sharing = panel?.kind === 'share' ? data.cellars.find((c) => c.id === panel.cellarId) : undefined
  const select = (b: Bottle) => setPanel({ kind: 'detail', id: b.id })

  // To buy and the cellar meet here: a recommended wine goes on the list, a bought one into a cellar.
  const saveTasting = (entry: Tasting, photo: string | null | undefined) => {
    store.saveJournal((now) => ({ ...now, entries: [entry, ...now.entries.filter((e) => e.id !== entry.id)] }))
    if (photo !== undefined) store.savePhoto(entry.id, photo)
  }
  const saveToBuy = (wine: string, price: string, pick?: string) =>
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
        ...(pick ? { pick } : {}),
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
    store.saveJournal((now) => ({ ...now, entries: now.entries.map((e) => (e.id === entry.id ? { ...e, wantToBuy: false } : e)) }))
    setView('cellar')
    setCellarId(target.id)
    setPanel({ kind: 'detail', id: bottle.id })
  }

  const addCellar = () => setPanel({ kind: 'newCellar' })
  const removeCellar = () => {
    const count = data.bottles.filter((b) => b.cellarId === selected!.id).length
    const others = (selected!.members?.length ?? 1) + (selected!.viewers?.length ?? 0) > 1
    const note = others ? t(' It will disappear for everyone it is shared with.') : ''
    if (window.confirm(t('Delete the cellar "{name}" and its {count} wines? This cannot be undone.{note}', { name: selected!.name, count, note }))) {
      store.deleteCellar(selected!.id)
    }
  }

  return (
    <div className="min-h-dvh pb-24">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5">
        <span className="w-10" aria-hidden="true" />
        <Brand title={title} />
        <button
          type="button"
          onClick={() => setPanel({ kind: 'settings' })}
          className="flex size-10 items-center justify-center rounded-full border text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          {account ? <span className="uppercase">{account[0]}</span> : <UserRound className="size-4" aria-hidden="true" />}
          <span className="sr-only">{t('Settings')}</span>
        </button>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-6">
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
            onSaveToBuy={(wine) => saveToBuy(wine, '')}
          />
        )}

        {view === 'buy' && (
          <BuyPage
            journal={store.journal}
            photos={store.photos}
            onSave={store.saveJournal}
            onSavePhoto={store.savePhoto}
            onBought={bought}
          />
        )}

        {/* The sommelier draws on the person's own cellars, not on cellars friends share to look at. */}
        {/* Once opened it stays, hidden, so that an answer on its way is not lost by changing tab. */}
        {(view === 'sommelier' || sommelierOpened) && (
          <Sommelier
            hidden={view !== 'sommelier'}
            bottles={myBottles}
            rated={myBottles}
            journal={store.journal.entries}
            profile={profile}
            sharedLink={SHARED_LINK}
            onSelect={select}
            onSaveToBuy={saveToBuy}
            onFeedback={(f) => store.saveProfile({ ...profile, feedback: [f, ...(profile.feedback ?? [])].slice(0, 50) })}
            onPick={(p) => store.saveProfile({ ...profile, picks: [p, ...(profile.picks ?? [])].slice(0, 100) })}
          />
        )}

        {cellarView && (
          <section aria-labelledby="my-wines" className="flex flex-col gap-5">
            {!showGrid && selected && several ? (
              // Inside one cellar: the cellar is the title, with the way back above it.
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setCellarId(MINE)}
                  className="-ml-1 flex items-center gap-0.5 self-start text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  {t('My wines')}
                </button>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h1 id="my-wines" className="sb-title text-2xl text-balance">
                      {t(selected.name)}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                      {t('{n} bottles', { n: here.bottles })}
                      {here.total > 0 && <> · {euros(here.total)}</>}
                    </p>
                    {!selectedEditable && <p className="text-xs text-muted-foreground">{t('Shared with you to look at. You cannot change it.')}</p>}
                    {selectedEditable && <StorageChoice cellar={selected} store={store} />}
                  </div>
                  {selectedEditable && store.shareCellar && store.isOwner(selected.id) && (
                    <Button
                      variant="outline"
                      className="size-11 shrink-0 rounded-full p-0"
                      onClick={() => setPanel({ kind: 'share', cellarId: selected.id })}
                      aria-label={t('Share')}
                    >
                      <UserPlus aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h1 id="my-wines" className="sb-title text-2xl">
                    {t('My wines')}
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    {t('{n} bottles', { n: mine.bottles })} · {euros(mine.total)}
                  </p>
                  {editableCellars.length === 1 && <StorageChoice cellar={editableCellars[0]} store={store} />}
                </div>
                <Button variant="outline" className="size-11 rounded-full p-0" onClick={addCellar} aria-label={t('New cellar')}>
                  <Plus aria-hidden="true" />
                </Button>
              </div>
            )}

            <label className="relative block">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(selected || !several ? 'Search this cellar' : 'Search all my wines')}
                className="h-12 w-full rounded-full border bg-background pl-11 pr-4 text-sm outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground"
              />
            </label>

            <OpenFirst bottles={showGrid ? myBottles : inCellar} onSelect={select} />

            {showGrid ? (
              <CellarGrid cellars={data.cellars} bottles={data.bottles} canEdit={store.canEdit} onOpen={openCellar} />
            ) : (
              <>
                <div className="flex flex-col">
                  {typesHere.length > 1 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5 border-b border-dashed border-foreground/25 pb-2.5" role="group" aria-label={t('Type')}>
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
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Drinking window')}>
                    <FilterChip sub={typesHere.length > 1} active={status === null} onClick={() => setStatus(null)}>
                      {t('All')} <span className="tabular-nums text-muted-foreground">{scoped.reduce((n, b) => n + b.quantity, 0)}</span>
                    </FilterChip>
                    {statusCounts.map(({ status: st, n }) => (
                      <FilterChip key={st} sub={typesHere.length > 1} active={status === st} onClick={() => setStatus(status === st ? null : st)}>
                        <StatusDot status={st} />
                        {t(st)} <span className="tabular-nums text-muted-foreground">{n}</span>
                      </FilterChip>
                    ))}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-3 border-t pt-4">
                  <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {visible.length} {t(visible.length === 1 ? 'wine' : 'wines')}
                  </span>
                  <Segmented
                    label={t('View')}
                    value={layout}
                    onChange={setLayout}
                    options={[
                      { id: 'list', label: t('List') },
                      { id: 'timeline', label: t('Timeline') },
                    ]}
                  />
                </div>

                {layout === 'list' ? (
                  <WineList bottles={visible} onSelect={select} cellarOf={several && !selected ? cellarName : undefined} />
                ) : (
                  <>
                    <ComingUp bottles={inCellar} onSelect={select} />
                    <TimelineView bottles={visible} onSelect={select} />
                  </>
                )}

                <CellarDetails bottles={inCellar} />

                {selected && store.isOwner(selected.id) && editableCellars.length > 1 && (
                  <Button variant="danger" className="h-8 self-start px-0 text-xs" onClick={removeCellar}>
                    {t('Delete cellar')}
                  </Button>
                )}
                {selected && !store.isOwner(selected.id) && store.leaveCellar && (
                  <Button
                    variant="danger"
                    className="h-8 self-start px-0 text-xs"
                    onClick={() => {
                      if (window.confirm(t('Leave "{name}"? It disappears from your app until its owner shares it again.', { name: selected.name }))) {
                        store.leaveCellar!(selected.id)
                        setCellarId(MINE)
                      }
                    }}
                  >
                    {t('Leave this cellar')}
                  </Button>
                )}
              </>
            )}

          </section>
        )}
      </main>

      <nav
        aria-label={t('Menu')}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center">
          {[VIEWS[0], VIEWS[1], null, VIEWS[2], VIEWS[3]].map((v) =>
            v === null ? (
              <div key="add" className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setPanel({ kind: 'add' })}
                  className="-mt-7 flex size-16 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95"
                >
                  <Camera className="size-6" aria-hidden="true" />
                  <span className="sr-only">{t('Add a wine')}</span>
                </button>
              </div>
            ) : (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  if (v.id === 'cellar' && view === 'cellar') setCellarId(MINE)
                  if (v.id === 'sommelier') setSommelierOpened(true)
                  setView(v.id)
                  window.scrollTo({ top: 0 })
                }}
                aria-current={view === v.id ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-1 text-[11px] transition-colors',
                  view === v.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <v.icon className={cn('size-5', view === v.id && 'fill-current/10')} aria-hidden="true" />
                {v.label}
              </button>
            ),
          )}
        </div>
      </nav>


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
        {panel?.kind === 'settings' && (
          <Settings
            account={account}
            profile={profile}
            title={title}
            showcase={!data.cellars.some((c) => c.name === SHOWCASE_CELLAR)}
            onDeleteData={store.deleteMyData}
            onSaveProfile={(p) => {
              store.saveProfile(p)
              setPanel(null)
            }}
            onShowcase={() => {
              store.addCellar(SHOWCASE_CELLAR, showcaseBottles())
              setPanel(null)
              setView('cellar')
            }}
          />
        )}
        {panel?.kind === 'newCellar' && (
          <NewCellarForm
            onCreate={(name) => {
              store.addCellar(name)
              setPanel(null)
            }}
          />
        )}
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
