import type { View } from './journal'
export type Outing = { destination: string; timing: string; directions: string }

export type Story = View & {
  photo: string
  tags: string[]
  lat: number
  lng: number
  kind?: 'area' | 'pin' | 'place'
}
function example(
  id: string,
  title: string,
  place: string,
  lat: number,
  lng: number,
  period: string,
  credit: string,
  tags: string[],
  note: string,
  wide = false,
): Story {
  return {
    id,
    title,
    place,
    period,
    lat,
    lng,
    credit,
    tags,
    note,
    wide,
    saved: 0,
    photo: `/photos/${id}.webp`,
  }
}
export const examples = [
  example(
    'river',
    'Last light on the East River',
    'Brooklyn Bridge Park',
    40.7016,
    -73.9971,
    'October 2019',
    'Pierre Blaché',
    ['Waterfront', 'Golden hour', 'Skyline', 'Brooklyn'],
    'The windows came on one by one. Out in the water, two rows of old pilings still trace the shape of a pier.',
    true,
  ),
  example(
    'pond',
    'Autumn at the lake',
    'The Ramble',
    40.7774,
    -73.9698,
    'November 2025',
    'Julian Lupyan',
    ['Parks', 'Autumn', 'Quiet', 'Manhattan'],
    'The far bank was almost all copper. Each gust crossed the water before it reached the trees.',
  ),
  example(
    'bridge',
    'Between the cables',
    'Brooklyn Bridge',
    40.7061,
    -73.9969,
    'February 2015',
    'Anthony Delanoix',
    ['Architecture', 'Brooklyn'],
    'Look up halfway across. For a second the cables line up like the strings of a harp.',
  ),
  example(
    'coney',
    'The end of the boardwalk',
    'Coney Island',
    40.5719,
    -73.9856,
    'March 2025',
    'Ilgar Muradov',
    ['Waterfront', 'Golden hour', 'Brooklyn', 'Quiet'],
    'The Parachute Jump was the last thing still visible against the sky.',
  ),
  example(
    'bench',
    'A bench in the shade',
    'Central Park',
    40.7812,
    -73.9665,
    'November 2025',
    'Julian Lupyan',
    ['Parks', 'Autumn', 'Quiet', 'Manhattan'],
    'A row of empty seats facing the path. Just enough light coming through to read.',
  ),
  example(
    'sky',
    'Above the clouds',
    'One World Observatory',
    40.7127,
    -74.0134,
    'July 2023',
    'Alfred Twu',
    ['Skyline', 'Manhattan', 'Architecture'],
    'The low clouds slipped between the buildings, hiding whole streets at a time.',
    true,
  ),
  example(
    'lights',
    'After the lights come on',
    'Brooklyn Bridge Park',
    40.7016,
    -73.9971,
    'April 2017',
    'Kai Pilger',
    ['Waterfront', 'Night', 'Brooklyn', 'Architecture'],
    'After dark, the lights on the bridge draw a line across the river.',
  ),
  example(
    'garden',
    'A city in miniature',
    'New York Botanical Garden',
    40.8623,
    -73.878,
    'December 2024',
    'Reconrabbit',
    ['Parks', 'Architecture', 'The Bronx'],
    'A tiny Manhattan tucked between the leaves at the Holiday Train Show.',
  ),
]
