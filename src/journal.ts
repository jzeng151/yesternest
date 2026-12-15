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
export type Memory = Details & { photo: Blob; audio?: Blob }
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
export async function localUpdate(m: Memory) {
  const db = await open()
  try {
    const tx = db.transaction('memories', 'readwrite')
    const update = tx.store.getKey(m.id).then((key) => {
      if (key === undefined) throw Error('This memory was deleted. Your changes weren’t saved.')
      return tx.store.put(m)
    })
    await Promise.all([update, tx.done])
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
