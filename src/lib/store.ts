import { useEffect, useRef, useState } from 'react'
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  getDocs,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import type { Bottle, Cellar, CellarData, Journal, Profile, Storage } from '../types'
import { deleteUser, GoogleAuthProvider, reauthenticateWithPopup, signOut } from 'firebase/auth'
import { auth, db } from './firebase'

const NO_PROFILE: Profile = { about: '', tastings: [] }
const NO_JOURNAL: Journal = { entries: [], friends: [] }

export type Role = 'edit' | 'view'

// A friend's journal: null until they add this person as a friend too.
export interface FriendJournal {
  email: string
  journal: Journal | null
  photos: Photos
}

// Label photos for journal entries, by entry id. Kept apart from the journal so
// that it stays small: Firestore limits one document to 1 MB.
export type Photos = Record<string, string>

// The screens talk to a Store and do not know where the cellar is kept.
export interface Store {
  data: CellarData
  // Whether this person can change a cellar, or only look at it.
  canEdit: (cellarId: string) => boolean
  // Whether this person owns the cellar: shares it, removes people, deletes it.
  isOwner: (cellarId: string) => boolean
  // Takes this person off a cellar someone else owns.
  leaveCellar?: (cellarId: string) => void
  // Deletes everything this person keeps in the app, then their account. Cellars they
  // own pass to the next editor, or are deleted when nobody else edits them.
  deleteMyData: () => Promise<void>
  // The signed-in person's own taste. Never shared, not even with friends.
  profile: Profile
  saveProfile: (profile: Profile) => void
  // The person's wine journal, which the friends listed in it can read.
  journal: Journal
  // Give a function when the change starts from something read earlier, so that it
  // applies to the journal as it is now.
  saveJournal: (change: Journal | ((now: Journal) => Journal)) => void
  friendJournals: FriendJournal[]
  photos: Photos
  savePhoto: (entryId: string, dataUrl: string | null) => void
  ready: boolean
  // The last failure reading or saving, in the storage's own words.
  error?: string
  putBottle: (bottle: Bottle) => void
  deleteBottle: (bottle: Bottle) => void
  // A new cellar, optionally filled with bottles from the start.
  addCellar: (name: string, bottles?: Omit<Bottle, 'cellarId'>[]) => void
  // Removes the cellar and every bottle in it, for all its members.
  deleteCellar: (cellarId: string) => void
  // How the cellar is kept. Anyone who can edit the cellar can change it.
  setStorage: (cellarId: string, storage: Storage) => void
  // Only shared storage can give another person access to a cellar.
  shareCellar?: (cellarId: string, email: string, role: Role) => void
  unshareCellar?: (cellarId: string, email: string) => void
}

export function newId(): string {
  return crypto.randomUUID()
}

const KEY = 'private-sommelier:v1'
const PROFILE_KEY = 'private-sommelier:profile:v1'
const JOURNAL_KEY = 'private-sommelier:journal:v1'
const PHOTOS_KEY = 'private-sommelier:photos:v1'

const EMPTY: CellarData = { cellars: [{ id: 'main', name: 'Main cellar' }], bottles: [] }

function useSaved<T>(key: string, empty: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return { ...empty, ...JSON.parse(localStorage.getItem(key) ?? 'null') }
    } catch {
      return empty
    }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

// Moves journal entries kept in the profile before the journal existed.
function useMoveOldTastings(profile: Profile, journal: Journal | null, saveProfile: (p: Profile) => void, saveJournal: (j: Journal) => void) {
  useEffect(() => {
    if (!journal || profile.tastings.length === 0) return
    saveJournal({ ...journal, entries: [...profile.tastings, ...journal.entries] })
    saveProfile({ ...profile, tastings: [] })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when old entries are found
  }, [profile.tastings.length, journal === null])
}

// The cellar kept in this browser, on one device.
export function useLocalStore(): Store {
  const [data, setData] = useSaved<CellarData>(KEY, EMPTY)
  const [profile, setProfile] = useSaved<Profile>(PROFILE_KEY, NO_PROFILE)
  const [journal, setJournal] = useSaved<Journal>(JOURNAL_KEY, NO_JOURNAL)
  const [photos, setPhotos] = useSaved<Photos>(PHOTOS_KEY, {})
  useMoveOldTastings(profile, journal, setProfile, setJournal)

  return {
    data,
    canEdit: () => true,
    isOwner: () => true,
    deleteMyData: async () => {
      for (const key of [KEY, PROFILE_KEY, JOURNAL_KEY, PHOTOS_KEY]) localStorage.removeItem(key)
      location.reload()
    },
    profile,
    saveProfile: setProfile,
    journal,
    saveJournal: setJournal,
    friendJournals: [],
    photos,
    savePhoto: (id, dataUrl) =>
      setPhotos((all) => {
        const next = { ...all }
        if (dataUrl) next[id] = dataUrl
        else delete next[id]
        return next
      }),
    ready: true,
    putBottle: (bottle) =>
      setData((d) => ({
        ...d,
        bottles: d.bottles.some((b) => b.id === bottle.id)
          ? d.bottles.map((b) => (b.id === bottle.id ? bottle : b))
          : [...d.bottles, bottle],
      })),
    deleteBottle: (bottle) => setData((d) => ({ ...d, bottles: d.bottles.filter((b) => b.id !== bottle.id) })),
    addCellar: (name, bottles = []) => {
      const cellarId = newId()
      setData((d) => ({
        cellars: [...d.cellars, { id: cellarId, name }],
        bottles: [...d.bottles, ...bottles.map((b) => ({ ...b, cellarId }))],
      }))
    },
    setStorage: (cellarId, storage) =>
      setData((d) => ({ ...d, cellars: d.cellars.map((c) => (c.id === cellarId ? { ...c, storage } : c)) })),
    deleteCellar: (cellarId) =>
      setData((d) => ({
        cellars: d.cellars.filter((c) => c.id !== cellarId),
        bottles: d.bottles.filter((b) => b.cellarId !== cellarId),
      })),
  }
}

const toCellar = (id: string, d: Record<string, unknown>): Cellar => ({
  id,
  name: d.name as string,
  members: (d.members as string[]) ?? [],
  viewers: (d.viewers as string[]) ?? [],
  owner: (d.owner as string | undefined) ?? ((d.members as string[]) ?? [])[0],
  ...(d.storage ? { storage: d.storage as Storage } : {}),
})

// Cellars shared through Firestore. A cellar's members can change it and its
// viewers can only look; both are listed by email. Its bottles live under it:
// cellars/{cellarId}/bottles/{bottleId}. The email must be spelled exactly as
// in the sign-in token, which the access rules compare it with.
export function useFirebaseStore(email: string): Store {
  const [editable, setEditable] = useState<Cellar[] | null>(null)
  const [viewable, setViewable] = useState<Cellar[]>([])
  const [bottles, setBottles] = useState<Record<string, Bottle[]>>({})
  const [error, setError] = useState<string>()
  const fail = (doing: string) => (e: Error) => setError(`${doing}: ${e.message}`)
  const createdFirst = useRef(false)

  useEffect(() => {
    const mine = query(collection(db!, 'cellars'), where('members', 'array-contains', email))
    return onSnapshot(
      mine,
      // Also tells when the server confirms that there is nothing, after an empty answer from the phone.
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.empty) {
          // A first sign-in gets a cellar to start with. Wait for the server's
          // answer so that being offline does not create a second one, and try
          // only once so that a refused write is reported instead of repeated.
          if (!snap.metadata.fromCache && !createdFirst.current) {
            createdFirst.current = true
            addDoc(collection(db!, 'cellars'), { name: 'Main cellar', owner: email, members: [email], viewers: [] }).catch(
              fail('creating your first cellar'),
            )
          }
          return
        }
        setEditable(snap.docs.map((d) => toCellar(d.id, d.data())))
      },
      fail('reading your cellars'),
    )
  }, [email])

  useEffect(() => {
    const shared = query(collection(db!, 'cellars'), where('viewers', 'array-contains', email))
    return onSnapshot(shared, (snap) => setViewable(snap.docs.map((d) => toCellar(d.id, d.data()))), fail('reading shared cellars'))
  }, [email])

  const cellars = [...(editable ?? []), ...viewable.filter((v) => !editable?.some((e) => e.id === v.id))]
  const cellarIds = cellars.map((c) => c.id).join(',')
  useEffect(() => {
    const stops = cellarIds
      .split(',')
      .filter(Boolean)
      .map((id) =>
        onSnapshot(
          collection(db!, 'cellars', id, 'bottles'),
          (snap) => setBottles((all) => ({ ...all, [id]: snap.docs.map((d) => d.data() as Bottle) })),
          fail('reading the bottles'),
        ),
      )
    return () => stops.forEach((stop) => stop())
  }, [cellarIds])

  // The taste profile lives at profiles/{email}, readable only by that person.
  // It and the journal are each saved as one whole document, so a change must start from
  // the server's copy: an old one kept on this phone would undo changes made on another.
  // Until that copy arrives they are null and the app is not ready.
  const [savedProfile, setProfile] = useState<Profile | null>(null)
  const profile = savedProfile ?? NO_PROFILE
  const profileLoaded = useRef(false)
  useEffect(
    () =>
      onSnapshot(
        doc(db!, 'profiles', email),
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata.fromCache && !profileLoaded.current) return
          profileLoaded.current = true
          setProfile({ ...NO_PROFILE, ...(snap.data() as Partial<Profile> | undefined) })
        },
        fail('reading your taste profile'),
      ),
    [email],
  )
  const saveProfile = (next: Profile) =>
    void setDoc(doc(db!, 'profiles', email), next).catch(fail('saving your taste profile'))

  // The journal lives at journals/{email}. Who may read it is kept apart, at
  // access/{email}, which only its owner can see: friends never see each other's emails.
  // Journals saved before that kept the list in `friends`; it is moved on first load.
  const [savedJournal, setSavedJournal] = useState<Journal | null>(null)
  const [readers, setReaders] = useState<string[] | null>(null)
  const latestJournal = useRef<Journal | null>(null)
  const latestReaders = useRef<string[] | null>(null)
  const oldFriends = useRef<string[]>([])
  useEffect(
    () =>
      onSnapshot(
        doc(db!, 'journals', email),
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata.fromCache && !latestJournal.current) return
          const { friends = [], ...rest } = (snap.data() ?? {}) as Partial<Journal>
          oldFriends.current = friends
          latestJournal.current = { ...NO_JOURNAL, ...rest, friends: [] }
          setSavedJournal(latestJournal.current)
        },
        fail('reading your journal'),
      ),
    [email],
  )
  useEffect(
    () =>
      onSnapshot(
        doc(db!, 'access', email),
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.metadata.fromCache && !latestReaders.current) return
          latestReaders.current = (snap.data()?.readers as string[] | undefined) ?? []
          setReaders(latestReaders.current)
        },
        fail('reading who can see your journal'),
      ),
    [email],
  )
  // Moves an old friends list out of the journal, once both have loaded.
  const journalLoaded = savedJournal !== null
  const readersLoaded = readers !== null
  useEffect(() => {
    if (!journalLoaded || !readersLoaded || oldFriends.current.length === 0) return
    const all = [...new Set([...(latestReaders.current ?? []), ...oldFriends.current])]
    oldFriends.current = []
    void setDoc(doc(db!, 'access', email), { readers: all })
      .then(() => updateDoc(doc(db!, 'journals', email), { friends: deleteField() }))
      .catch(fail('making your friends list private'))
  }, [journalLoaded, readersLoaded, email])
  const journal: Journal | null = savedJournal && readers ? { ...savedJournal, friends: readers } : null
  const saveJournal: Store['saveJournal'] = (change) => {
    const now = { ...(latestJournal.current ?? NO_JOURNAL), friends: latestReaders.current ?? [] }
    const { friends, ...rest } = typeof change === 'function' ? change(now) : change
    latestJournal.current = { ...rest, friends: [] }
    setDoc(doc(db!, 'journals', email), rest).catch(fail('saving your journal'))
    if (friends.join() !== (latestReaders.current ?? []).join()) {
      latestReaders.current = friends
      setDoc(doc(db!, 'access', email), { readers: friends }).catch(fail('saving who can see your journal'))
    }
  }
  useMoveOldTastings(profile, journal, saveProfile, saveJournal)

  // Journal photos live at journals/{email}/photos/{entryId}, one small document each.
  const [photos, setPhotos] = useState<Photos>({})
  useEffect(
    () =>
      onSnapshot(
        collection(db!, 'journals', email, 'photos'),
        (snap) => setPhotos(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().data as string]))),
        fail('reading your photos'),
      ),
    [email],
  )

  // Friends' journals open only once they have added this person in return.
  const friendList = (journal?.friends ?? []).join(',')
  const [friendJournals, setFriendJournals] = useState<Record<string, Journal | null>>({})
  const [friendPhotos, setFriendPhotos] = useState<Record<string, Photos>>({})
  useEffect(() => {
    const stops = friendList
      .split(',')
      .filter(Boolean)
      .flatMap((friend) => [
        onSnapshot(
          doc(db!, 'journals', friend),
          (snap) => setFriendJournals((all) => ({ ...all, [friend]: { ...NO_JOURNAL, ...snap.data() } })),
          () => setFriendJournals((all) => ({ ...all, [friend]: null })),
        ),
        onSnapshot(
          collection(db!, 'journals', friend, 'photos'),
          (snap) =>
            setFriendPhotos((all) => ({
              ...all,
              [friend]: Object.fromEntries(snap.docs.map((d) => [d.id, d.data().data as string])),
            })),
          () => setFriendPhotos((all) => ({ ...all, [friend]: {} })),
        ),
      ])
    return () => stops.forEach((stop) => stop())
  }, [friendList])

  const data = { cellars, bottles: cellars.flatMap((c) => bottles[c.id] ?? []) }
  const ownerOf = (cellarId: string) => cellars.find((c) => c.id === cellarId)?.owner
  const cellarRef = (cellarId: string) => doc(db!, 'cellars', cellarId)
  const bottleRef = (b: Bottle) => doc(db!, 'cellars', b.cellarId, 'bottles', b.id)

  return {
    data,
    canEdit: (cellarId) => Boolean(editable?.some((c) => c.id === cellarId)),
    isOwner: (cellarId) => ownerOf(cellarId) === email,
    leaveCellar: (cellarId) =>
      void updateDoc(cellarRef(cellarId), { members: arrayRemove(email), viewers: arrayRemove(email) }).catch(
        fail('leaving the cellar'),
      ),
    deleteMyData: async () => {
      // No new first cellar while everything is being removed.
      createdFirst.current = true
      for (const c of cellars) {
        const others = (c.members ?? []).filter((m) => m !== email)
        if (c.owner !== email) {
          await updateDoc(cellarRef(c.id), { members: arrayRemove(email), viewers: arrayRemove(email) })
        } else if (others.length > 0) {
          await updateDoc(cellarRef(c.id), { owner: others[0], members: arrayRemove(email) })
        } else {
          const inside = await getDocs(collection(db!, 'cellars', c.id, 'bottles'))
          await Promise.all(inside.docs.map((d) => deleteDoc(d.ref)))
          await deleteDoc(cellarRef(c.id))
        }
      }
      const shots = await getDocs(collection(db!, 'journals', email, 'photos'))
      await Promise.all(shots.docs.map((d) => deleteDoc(d.ref)))
      await Promise.all(['journals', 'access', 'profiles'].map((c) => deleteDoc(doc(db!, c, email))))
      const user = auth!.currentUser
      if (!user) return
      try {
        await deleteUser(user)
      } catch (e) {
        // Google asks for a fresh sign-in before an account can go.
        if ((e as { code?: string }).code !== 'auth/requires-recent-login') throw e
        await reauthenticateWithPopup(user, new GoogleAuthProvider())
        await deleteUser(user)
      }
      await signOut(auth!).catch(() => undefined)
    },
    profile,
    saveProfile,
    journal: journal ?? NO_JOURNAL,
    saveJournal,
    friendJournals: (journal?.friends ?? []).map((friend) => ({
      email: friend,
      journal: friendJournals[friend] ?? null,
      photos: friendPhotos[friend] ?? {},
    })),
    photos,
    savePhoto: (id, dataUrl) => {
      const ref = doc(db!, 'journals', email, 'photos', id)
      ;(dataUrl ? setDoc(ref, { data: dataUrl }) : deleteDoc(ref)).catch(fail('saving the photo'))
    },
    ready: editable !== null && journal !== null && savedProfile !== null,
    error,
    putBottle: (bottle) => {
      const before = data.bottles.find((b) => b.id === bottle.id)
      if (before && before.cellarId !== bottle.cellarId) {
        deleteDoc(bottleRef(before)).catch(fail('moving the bottle'))
      }
      setDoc(bottleRef(bottle), bottle).catch(fail('saving the bottle'))
    },
    deleteBottle: (bottle) => void deleteDoc(bottleRef(bottle)).catch(fail('removing the bottle')),
    addCellar: (name, bottles = []) =>
      void addDoc(collection(db!, 'cellars'), { name, owner: email, members: [email], viewers: [] })
        .then((cellar) =>
          Promise.all(bottles.map((b) => setDoc(doc(cellar, 'bottles', b.id), { ...b, cellarId: cellar.id }))),
        )
        .catch(fail('creating the cellar')),
    // Bottles go first: the rules check the cellar's members to allow each removal.
    deleteCellar: (cellarId) =>
      void Promise.all((bottles[cellarId] ?? []).map((b) => deleteDoc(bottleRef(b))))
        .then(() => deleteDoc(doc(db!, 'cellars', cellarId)))
        .catch(fail('deleting the cellar')),
    setStorage: (cellarId, storage) =>
      void updateDoc(doc(db!, 'cellars', cellarId), { storage }).catch(fail('saving how the cellar is kept')),
    // A person is either a member or a viewer, never both.
    // Only the owner shares and removes people. Writing the owner also gives cellars
    // made before owners existed an owner of record.
    shareCellar: (cellarId, other, role) => {
      const who = other.trim().toLowerCase()
      void updateDoc(cellarRef(cellarId), {
        owner: email,
        members: role === 'edit' ? arrayUnion(who) : arrayRemove(who),
        viewers: role === 'view' ? arrayUnion(who) : arrayRemove(who),
      }).catch(fail('sharing the cellar'))
    },
    unshareCellar: (cellarId, other) =>
      void updateDoc(cellarRef(cellarId), { owner: email, members: arrayRemove(other), viewers: arrayRemove(other) }).catch(
        fail('removing access to the cellar'),
      ),
  }
}
