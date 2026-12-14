import { checkTransfer, sameDetails, type Details, type Memory, type View } from './journal'

export async function api<T = void>(
  path: string,
  method = 'GET',
  owner = '',
  data?: unknown,
): Promise<T> {
  const response = await fetch('/api/' + path, {
    method,
    credentials: 'same-origin',
    headers: {
      'X-Yesternest': owner || 'guest',
      ...(data ? { 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw Error(
      problem?.error ||
        (response.status === 404
          ? 'That memory is no longer available.'
          : 'Couldn’t complete this request. Please try again.'),
    )
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export type Library = { username: string | null; memories: View[] }
export const signedOut: Library = { username: null, memories: [] }
export async function sessionOwner() {
  return (await api<{ username: string | null }>('session')).username
}
export async function library(username: string): Promise<Library> {
  return { username, memories: await api<View[]>('memories', 'GET', username) }
}

function encode(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('Unable to read the photo.'))
    reader.readAsDataURL(file)
  })
}
export async function transfer(owner: string, m: Memory, current: () => boolean) {
  const { photo, audio, ...metadata } = m
  if (audio) throw Error('This memory contains a recording. Keep it on this device for now.')
  const image = await encode(photo)
  const samePhoto = async (file: Blob) => file.size === photo.size && (await encode(file)) === image
  await checkTransfer(m, 'upload', current, samePhoto)
  if (!current()) return
  await api('memories/' + m.id, 'PUT', owner, { ...metadata, image })
  if (!current()) return
  const confirmed = await library(owner)
  if (!current()) return
  const entry = confirmed.memories.find((item) => item.id === m.id)
  const path = `/api/memories/${m.id}/photo`
  if (!entry || !sameDetails(entry, m) || entry.photo !== path)
    throw Error('Unable to confirm the account memory details.')
  const response = await fetch(path, { headers: { 'X-Yesternest': owner }, cache: 'no-store' })
  if (!response.ok || !(await samePhoto(await response.blob())))
    throw Error('Unable to confirm the original photo in your account.')
  if (!current()) return
  if ((await sessionOwner()) !== owner)
    throw Error('Your account changed. Check your account before saving again.')
  if (!current()) return
  await checkTransfer(m, 'remove', current, samePhoto)
  return confirmed
}
export async function updateDetails(owner: string, m: Details) {
  const { title, place, note, wide, period, saved } = m
  await api('memories/' + m.id, 'PATCH', owner, { title, place, note, wide, period, saved })
}
