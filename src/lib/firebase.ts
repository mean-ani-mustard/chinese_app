// Everything that talks to Firebase lives in this file. The app imports it on demand (see
// useAccount), so people who never sign in never download the Firebase SDK.
import { initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
  type DocumentData,
  type WriteBatch,
} from 'firebase/firestore'
import { mergeMixUps } from './practice/mixups.ts'
import { mergeLogs } from './practiceLog.ts'
import type { ReviewState } from './review.ts'
import type { DayLog, Folder, LibraryText, MixUp, MixUps, PracticeLog, SavedWord, ToneStats } from '../types.ts'

// For now everything runs on the local Firebase emulators. A "demo-" project exists only there,
// so these values aren't secret and nothing is sent to Google. A real project comes with deployment.
const app = initializeApp({ apiKey: 'demo-api-key', authDomain: 'demo-dushu.firebaseapp.com', projectId: 'demo-dushu' })
const auth = getAuth(app)
const db = initializeFirestore(app, {
  // Keeps a copy of the account's data in the browser, so reading and saving also work offline.
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
})
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)

export interface AccountUser {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  provider: 'google' | 'password' | 'other'
}

function toAccountUser(user: User): AccountUser {
  const providerId = user.providerData[0]?.providerId
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    provider: providerId === 'google.com' ? 'google' : providerId === 'password' ? 'password' : 'other',
  }
}

// --- Account ---

const userDoc = (uid: string) => doc(db, 'users', uid)

async function saveProfile(user: User): Promise<void> {
  await setDoc(userDoc(user.uid), { displayName: user.displayName, email: user.email, photoURL: user.photoURL }, { merge: true })
}

export function watchUser(onChange: (user: AccountUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) saveProfile(user).catch(() => {})
    onChange(user ? toAccountUser(user) : null)
  })
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider())
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email, password)
}

// Returns the user again after the name is set, because the sign-in event fires before that.
export async function createAccount(name: string, email: string, password: string): Promise<AccountUser> {
  const { user } = await createUserWithEmailAndPassword(auth, email, password)
  if (name) await updateProfile(user, { displayName: name })
  await saveProfile(user)
  return toAccountUser(user)
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email)
}

export async function signOutUser(): Promise<void> {
  await signOut(auth)
}

export async function updateDisplayName(name: string): Promise<AccountUser | null> {
  const user = auth.currentUser
  if (!user) return null
  await updateProfile(user, { displayName: name })
  await saveProfile(user)
  return toAccountUser(user)
}

// --- Data: users/{uid}/texts, words, folders, practiceLog (a document per day) and mixUps (one per
// pair), plus fields on users/{uid} ---

export type CollectionName = 'texts' | 'words' | 'folders' | 'practiceLog' | 'mixUps'
export type ProfileField = 'toneStats'

const itemDoc = (uid: string, name: CollectionName, id: string) => doc(db, 'users', uid, name, id)

export function watchCollection<T>(
  uid: string,
  name: CollectionName,
  onItems: (items: T[]) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    collection(db, 'users', uid, name),
    (snapshot) => onItems(snapshot.docs.map((item) => item.data() as T)),
    onError,
  )
}

export function watchProfileField<T>(
  uid: string,
  field: ProfileField,
  onValue: (value: T | undefined) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(userDoc(uid), (snapshot) => onValue(snapshot.get(field) as T | undefined), onError)
}

export async function saveProfileField(uid: string, field: ProfileField, value: unknown): Promise<void> {
  await setDoc(userDoc(uid), { [field]: value }, { merge: true })
}

// A batch holds at most 500 writes; stay well under it.
async function commitInChunks(changes: ((batch: WriteBatch) => void)[]): Promise<void> {
  for (let i = 0; i < changes.length; i += 400) {
    const batch = writeBatch(db)
    for (const change of changes.slice(i, i + 400)) change(batch)
    await batch.commit()
  }
}

// Saves only what changed between two versions of a list: items that are new objects (added or
// edited; unchanged items keep their identity) and items that disappeared (deleted).
export async function writeChanges<T>(
  uid: string,
  name: CollectionName,
  idOf: (item: T) => string,
  previous: readonly T[],
  next: readonly T[],
): Promise<void> {
  const before = new Map(previous.map((item) => [idOf(item), item]))
  const after = new Map(next.map((item) => [idOf(item), item]))
  const changes: ((batch: WriteBatch) => void)[] = []
  for (const [id, item] of after) {
    if (before.get(id) !== item) changes.push((batch) => batch.set(itemDoc(uid, name, id), item as DocumentData))
  }
  for (const id of before.keys()) {
    if (!after.has(id)) changes.push((batch) => batch.delete(itemDoc(uid, name, id)))
  }
  await commitInChunks(changes)
}

export interface DeviceData {
  texts: LibraryText[]
  words: SavedWord[]
  folders: Folder[]
  toneStats: ToneStats
  practiceLog: PracticeLog
  mixUps: MixUps
}

export interface MoveSummary {
  texts: number
  words: number
}

// When a word was reviewed in both places, the more recent review knows best when it's due.
function newerReview(a: ReviewState | undefined, b: ReviewState | undefined): ReviewState | undefined {
  if (!a || !b) return a ?? b
  return (b.lastReviewAt ?? 0) > (a.lastReviewAt ?? 0) ? b : a
}

// Adds what was saved on this device to the account. A text already in the account isn't added
// twice, folders with the same name join ("Idioms" on two devices becomes one), a word saved in
// both places keeps every folder and its latest review, and tone results, practice days and
// mix-ups add up.
export async function moveIntoAccount(uid: string, device: DeviceData): Promise<MoveSummary> {
  const [textSnapshot, folderSnapshot, wordSnapshot, logSnapshot, mixUpSnapshot, profile] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'texts')),
    getDocs(collection(db, 'users', uid, 'folders')),
    getDocs(collection(db, 'users', uid, 'words')),
    getDocs(collection(db, 'users', uid, 'practiceLog')),
    getDocs(collection(db, 'users', uid, 'mixUps')),
    getDoc(userDoc(uid)),
  ])
  const accountContents = new Set(textSnapshot.docs.map((item) => (item.data() as LibraryText).content))
  const newTexts = device.texts.filter((text) => !accountContents.has(text.content))
  const accountFolders = folderSnapshot.docs.map((item) => item.data() as Folder)
  const accountWords = new Map(wordSnapshot.docs.map((item) => [item.id, item.data() as SavedWord]))

  const folderIds = new Map<string, string>()
  const newFolders = device.folders.filter((folder) => {
    const match = accountFolders.find((existing) => existing.name === folder.name)
    folderIds.set(folder.id, match?.id ?? folder.id)
    return !match
  })
  const remap = (ids: string[]) => ids.map((id) => folderIds.get(id) ?? id)

  const words = device.words.map((word): SavedWord => {
    const existing = accountWords.get(word.word)
    if (!existing) return { ...word, folderIds: [...new Set(remap(word.folderIds))] }
    return {
      ...existing,
      savedAt: Math.min(existing.savedAt, word.savedAt),
      folderIds: [...new Set([...existing.folderIds, ...remap(word.folderIds)])],
      sentence: existing.sentence || word.sentence,
      pinyin: existing.pinyin ?? word.pinyin,
      review: newerReview(existing.review, word.review),
    }
  })

  const toneStats: ToneStats = { ...((profile.get('toneStats') as ToneStats | undefined) ?? {}) }
  for (const [pair, result] of Object.entries(device.toneStats)) {
    const previous = toneStats[pair] ?? { right: 0, wrong: 0 }
    toneStats[pair] = { right: previous.right + result.right, wrong: previous.wrong + result.wrong }
  }

  // Only the days and pairs this device has need writing; the account's others stay as they are.
  const practiceLog = mergeLogs(
    Object.fromEntries(logSnapshot.docs.map((item) => [item.id, item.data() as DayLog])),
    device.practiceLog,
  )
  const mixUps = mergeMixUps(
    Object.fromEntries(mixUpSnapshot.docs.map((item) => [item.id, item.data() as MixUp])),
    device.mixUps,
  )

  // Texts can be large, so each goes in its own write; the small items share batches.
  for (const text of newTexts) await setDoc(itemDoc(uid, 'texts', text.id), text)
  const now = Date.now()
  await commitInChunks([
    ...newFolders.map((folder, index) => (batch: WriteBatch) =>
      batch.set(itemDoc(uid, 'folders', folder.id), { ...folder, createdAt: folder.createdAt ?? now + index }),
    ),
    ...words.map((word) => (batch: WriteBatch) => batch.set(itemDoc(uid, 'words', word.word), word)),
    ...Object.keys(device.practiceLog).map((date) => (batch: WriteBatch) =>
      batch.set(itemDoc(uid, 'practiceLog', date), practiceLog[date]),
    ),
    ...Object.keys(device.mixUps).map((key) => (batch: WriteBatch) => batch.set(itemDoc(uid, 'mixUps', key), mixUps[key])),
    (batch: WriteBatch) => batch.set(userDoc(uid), { toneStats }, { merge: true }),
  ])
  return { texts: newTexts.length, words: words.length }
}
