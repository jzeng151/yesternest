import { openDB } from 'idb'

export type Details = {
  id: string
  title: string
  place: string
  note: string
  period: string
  wide: boolean
  saved: number
}
export type Memory = Details & { readonly photo: Blob; audio?: Blob }

export function sameDetails(a: Details, b: Details) {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.note === b.note &&
    a.place === b.place &&
    a.period === b.period &&
    a.wide === b.wide &&
    a.saved === b.saved
  )
}

export const memoryMoves = () => new BroadcastChannel('yesternest:memory-moved')

// Reading Blob bytes is asynchronous and would close an IndexedDB transaction.
// Compare them first, then recheck the editable fields in the final transaction.
export async function checkTransfer(
  snapshot: Memory,
  phase: 'upload' | 'remove',
  current: () => boolean,
  samePhoto: (photo: Blob) => Promise<boolean>,
) {
  const changed = 'This browser memory changed. Reload your journal before trying again.'
  function check(stored?: Memory) {
    if (!stored) throw Error('This browser memory was deleted. Reload your journal.')
    if (
      !sameDetails(stored, snapshot) ||
      stored.audio ||
      stored.photo.size !== snapshot.photo.size ||
      stored.photo.type !== snapshot.photo.type
    )
      throw Error(changed)
    return stored.photo
  }
  const db = await open()
  try {
    const photo = check(await db.get('memories', snapshot.id))
    if (!current()) return
    if (!(await samePhoto(photo))) throw Error(changed)
    const tx = db.transaction('memories', 'readwrite')
    check(await tx.store.get(snapshot.id))
    if (!current()) return
    if (phase === 'remove') {
      await Promise.all([tx.store.delete(snapshot.id), tx.done])
      const channel = memoryMoves()
      channel.postMessage(snapshot.id)
      channel.close()
    }
  } finally {
    db.close()
  }
}
export const blank = (): Details => ({
  id: crypto.randomUUID(),
  title: '',
  place: '',
  note: '',
  period: '',
  wide: false,
  saved: Date.now(),
})
export const nameOf = (m: Details) => m.title || m.place || 'Untitled memory'
const open = () =>
  openDB('yesternest', 1, {
    upgrade(db) {
      db.createObjectStore('memories', { keyPath: 'id' })
    },
  })
export async function localList(): Promise<Memory[]> {
  const db = await open()
  try {
    return (await db.getAll('memories')).sort((a, b) => b.saved - a.saved)
  } finally {
    db.close()
  }
}
export async function localInsert(m: Memory) {
  const db = await open()
  try {
    await db.add('memories', m)
  } finally {
    db.close()
  }
}
export async function localUpdate({ id, title, place, note, period, wide }: Details) {
  const db = await open()
  try {
    const tx = db.transaction('memories', 'readwrite')
    const update = tx.store.get(id).then(async (stored?: Memory) => {
      if (!stored) throw Error('This memory was deleted. Your changes weren’t saved.')
      // The original photo belongs to this ID, never to an editor's snapshot.
      const updated = { ...stored, title, place, note, period, wide }
      await tx.store.put(updated)
      return updated
    })
    const [updated] = await Promise.all([update, tx.done])
    return updated
  } finally {
    db.close()
  }
}
export async function photoMemory(file: File): Promise<Memory> {
  if (
    !['image/jpeg', 'image/webp', 'image/png'].includes(file.type) ||
    file.size > 20 * 1024 * 1024
  )
    throw Error('Choose a JPEG, PNG or WebP up to 20 MB. For HEIC, export a JPEG first.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => {
      throw Error('This image cannot be opened. Try another photo.')
    })
    return { ...blank(), wide: image.naturalWidth / image.naturalHeight >= 2, photo: file }
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function localDelete(id: string) {
  const db = await open()
  try {
    await db.delete('memories', id)
  } finally {
    db.close()
  }
}
export type View = Details & {
  photo: Blob | string
  audio?: Blob | string
  tags?: string[]
  credit?: string
}
