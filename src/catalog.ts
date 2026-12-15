export const locations = [
  { place: 'Brooklyn Bridge Park', lat: 40.7016, lng: -73.9971 },
  { place: 'Central Park', lat: 40.7812, lng: -73.9665 },
  { place: 'The Ramble', lat: 40.7774, lng: -73.9698 },
  { place: 'Brooklyn Bridge', lat: 40.7061, lng: -73.9969 },
  { place: 'Coney Island', lat: 40.5719, lng: -73.9856 },
  { place: 'Pier 1', lat: 40.7025, lng: -73.9977 },
  { place: 'Prospect Park', lat: 40.6602, lng: -73.969 },
  { place: 'The High Line', lat: 40.7478, lng: -74.0048 },
  { place: 'DUMBO', lat: 40.7033, lng: -73.9881 },
  { place: 'Greenwich Village', lat: 40.7336, lng: -74.0027 },
  { place: 'Harlem', lat: 40.8116, lng: -73.9465 },
  { place: 'Queens', lat: 40.7282, lng: -73.7949 },
  { place: 'Manhattan', lat: 40.7831, lng: -73.9712 },
  { place: 'Brooklyn', lat: 40.6782, lng: -73.9442 },
  { place: 'The Bronx', lat: 40.8448, lng: -73.8648 },
  { place: 'Staten Island', lat: 40.5795, lng: -74.1502 },
  { place: 'New York Botanical Garden', lat: 40.8623, lng: -73.878 },
  { place: 'One World Observatory', lat: 40.7127, lng: -74.0134 },
  { place: 'Gantry Plaza State Park', lat: 40.7476, lng: -73.958 },
  { place: 'Astoria Park', lat: 40.7795, lng: -73.922 },
  { place: 'Rockaway Beach', lat: 40.5829, lng: -73.823 },
  { place: 'Van Cortlandt Park', lat: 40.8976, lng: -73.8835 },
  { place: 'Snug Harbor', lat: 40.6424, lng: -74.102 },
]
export const featuredTags = [
  'Waterfront',
  'Golden hour',
  'Parks',
  'Architecture',
  'Night',
  'Skyline',
  'Quiet',
  'Morning',
  'Sunrise',
  'Sunset',
  'Blue hour',
  'Rain',
  'Snow',
  'Autumn',
  'Winter',
  'Spring',
  'Summer',
  'After rain',
  'Birdsong',
  'Waves',
  'Street music',
  'Lively',
  'Nostalgic',
  'Reading',
  'Walking',
  'Photography',
  'Garden',
  'Beach',
  'Bridges',
  'Street life',
  'Coffee',
  'Manhattan',
  'Brooklyn',
  'Queens',
  'The Bronx',
  'Staten Island',
]
export function tagKey(t: string) {
  return t
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
}
export function catalog(labels: string[]) {
  const result = new Map<string, string>()
  for (const t of [...featuredTags, ...labels]) if (!result.has(tagKey(t))) result.set(tagKey(t), t)
  return result
}
export type Point = { lat: number; lng: number }
export type PublicDetails = Point & {
  kind: 'place' | 'area' | 'pin'
  title: string
  note: string
  place: string
  wide: boolean
  tags: string[]
}
export function rounded({ lat, lng }: Point) {
  return { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100 }
}
