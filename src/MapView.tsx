import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Point } from './catalog'
import type { Story } from './places'
import './map.css'

type Spot = Point & { place: string; kind?: string }
function makeMap(el: HTMLElement, onError: () => void) {
  const map = L.map(el, {
    scrollWheelZoom: false,
    minZoom: 9,
    maxZoom: 18,
    maxBounds: [
      [40.32, -74.48],
      [41.06, -73.47],
    ],
  })
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    referrerPolicy: 'strict-origin',
    maxZoom: 18,
  })
    .on('tileerror', onError)
    .addTo(map)
  const observer = new ResizeObserver(() => map.invalidateSize())
  observer.observe(el)
  map.on('unload', () => observer.disconnect())
  return map
}
function draw(map: L.Map, p: Spot, count?: number) {
  const latlng = L.latLng(p.lat, p.lng)
  if (p.kind === 'area') L.circle(latlng, { radius: 800, color: '#174b3c', weight: 2 }).addTo(map)
  const marker = L.marker(latlng, {
    icon: L.divIcon({ className: 'pin', html: count ? String(count) : '•', iconSize: [34, 34] }),
    keyboard: !!count,
    interactive: !!count,
  })
  if (count)
    marker.on('add', () => {
      const el = marker.getElement()!
      el.setAttribute(
        'aria-label',
        `Explore ${p.place}, ${count} ${count === 1 ? 'memory' : 'memories'}`,
      )
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          marker.fire('click')
        }
      })
    })
  return marker.addTo(map)
}
export function Picker({ point, onPick }: { point?: Spot; onPick?: (p: Point) => void }) {
  const el = useRef<HTMLDivElement>(null),
    [error, fail] = useState(false)
  const callback = useRef(onPick)
  callback.current = onPick
  const lat = point?.lat,
    lng = point?.lng,
    kind = point?.kind,
    place = point?.place
  useEffect(() => {
    const map = makeMap(el.current!, () => fail(true))
    if (lat != null && lng != null) {
      map.setView([lat, lng], kind === 'area' ? 12 : 14)
      draw(map, { lat, lng, place: place || '', kind })
    } else map.setView([40.737, -73.972], 10)
    map.on('click', (e) => {
      const { lat, lng } = e.latlng
      if (lat >= 40.45 && lat <= 40.93 && lng >= -74.29 && lng <= -73.67)
        callback.current?.({ lat, lng })
    })
    return () => {
      map.remove()
    }
  }, [lat, lng, kind, place])
  return (
    <>
      <div className="locator" aria-label="Public position" ref={el} />
      {error && <small>Some map tiles didn’t load. Check the location label before sharing.</small>}
    </>
  )
}
export function PlaceMap({ stories }: { stories: Story[] }) {
  const el = useRef<HTMLDivElement>(null),
    [selected, pick] = useState(''),
    [error, fail] = useState(false)
  const groups = new Map<string, Story[]>()
  for (const m of stories) {
    const k = `${m.lat},${m.lng}`
    groups.set(k, [...(groups.get(k) ?? []), m])
  }
  const signature = JSON.stringify(
    [...groups].map(([k, rows]) => [k, rows[0].place, rows[0].kind, rows.length]),
  )
  useEffect(() => {
    const map = makeMap(el.current!, () => fail(true))
    const bounds = L.latLngBounds([])
    for (const [k, rows] of groups) {
      const p = rows[0]
      bounds.extend([p.lat, p.lng])
      draw(map, p, rows.length).on('click', () => pick(k))
    }
    map.fitBounds(bounds, { padding: [34, 34], maxZoom: 13 })
    return () => {
      map.remove()
    }
  }, [signature])
  const rows = groups.get(selected) ?? stories
  return (
    <section className="atlas">
      <div ref={el} className="map" aria-label="Memories in New York City" />
      <div className="places">
        {error && <p>Some map tiles didn’t load. Explore the places below.</p>}
        <div className="place-head">
          <b>
            {groups.has(selected)
              ? rows[0].place
              : `${groups.size} ${groups.size === 1 ? 'place' : 'places'}`}
          </b>
          {groups.has(selected) && (
            <button className="line" onClick={() => pick('')}>
              Show all
            </button>
          )}
        </div>
        {rows.map((m) => (
          <a key={m.id} href={'#/visit/' + m.id}>
            <img src={m.photo} alt="" loading="lazy" />
            <span>
              {m.title}
              <small>
                {m.kind === 'area' ? 'Near ' : ''}
                {m.place}
              </small>
            </span>
          </a>
        ))}
      </div>
    </section>
  )
}
