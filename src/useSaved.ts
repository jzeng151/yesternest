import { useEffect, useState } from 'react'
import type { Outing, Story } from './places'

const bookmarkPrefix = 'reading:'
const outingPrefix = 'outing:'

// The same itinerary is one bookmark, even in two tabs. Never persist the chat,
// photo, group offer or planKey. A change of activity or timing makes a new outing.
function outingKey({ destination, timing, directions }: Outing) {
  return outingPrefix + JSON.stringify([destination, timing, directions])
}

function readOuting(key: string) {
  try {
    const fields = JSON.parse(key.slice(outingPrefix.length))
    const savedAt = Number(localStorage.getItem(key))
    if (
      !Array.isArray(fields) ||
      fields.length !== 3 ||
      !fields.every((field) => typeof field === 'string' && field.trim()) ||
      !(savedAt > 0 && Number.isFinite(new Date(savedAt).getTime()))
    )
      return
    const [destination, timing, directions] = fields
    return { destination, timing, directions, savedAt, key }
  } catch {
    // One malformed entry must not hide the rest of the collection.
  }
}

function legacyBookmarks(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem('reading') || '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

function readSaved() {
  const bookmarks = new Set(legacyBookmarks())
  const outings: (Outing & { savedAt: number; key: string })[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(outingPrefix)) {
        const outing = readOuting(key)
        if (outing) outings.push(outing)
      }
      if (!key.startsWith(bookmarkPrefix)) continue
      const id = key.slice(bookmarkPrefix.length)
      if (localStorage.getItem(key) === '1') bookmarks.add(id)
      else bookmarks.delete(id)
    }
  } catch {
    // Browsers can block access to storage. Report failures when the visitor tries to save.
  }
  return { bookmarks, outings: outings.sort((a, b) => b.savedAt - a.savedAt) }
}

export function useSaved(stories: Story[], availableIds?: ReadonlySet<string>) {
  const [data, setData] = useState(readSaved)
  useEffect(() => {
    const sync = () => setData(readSaved())
    addEventListener('storage', sync)
    sync()
    return () => removeEventListener('storage', sync)
  }, [])

  // Only fall back to all local bookmarks before the first successful load.
  const memories = stories.filter((story) => data.bookmarks.has(story.id))
  const memoryCount = availableIds
    ? [...data.bookmarks].filter((id) => availableIds.has(id)).length
    : data.bookmarks.size
  function toggleMemory(id: string) {
    // One key per memory keeps concurrent changes in other tabs intact.
    localStorage.setItem(bookmarkPrefix + id, data.bookmarks.has(id) ? '0' : '1')
    setData(readSaved())
  }
  function hasOuting(outing: Outing) {
    const key = outingKey(outing)
    return data.outings.some((item) => item.key === key)
  }
  function setOuting(outing: Outing, keep: boolean) {
    const key = outingKey(outing)
    if (keep) localStorage.setItem(key, String(Date.now()))
    else localStorage.removeItem(key)
    setData(readSaved())
  }
  return { ...data, memories, memoryCount, toggleMemory, hasOuting, setOuting }
}

export type Saved = ReturnType<typeof useSaved>
