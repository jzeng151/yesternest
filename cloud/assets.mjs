import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { examples } from '../src/places.ts'

// Keep public editorial media available without a runtime image transformation.
await mkdir('dist/api/linq/photos', { recursive: true })
for (const { id, photo } of examples) {
  await sharp('public' + photo)
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toFile(`dist/api/linq/photos/${id}.jpg`)
}
