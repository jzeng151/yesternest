import { test, expect } from '@playwright/test'

test('Explore counts memories and map locations in the same filtered collection', async ({
  page,
}) => {
  await page.route('**/api/stories', (route) => route.fulfill({ json: [] }))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/')
  const summary = page.getByRole('status', { name: 'Collection size' })
  await expect(summary).toHaveText('8 memories across 7 places')
  await page.getByRole('button', { name: 'Waterfront' }).click()
  await expect(summary).toHaveText('Showing 3 of 8 memories across 2 places')
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await expect(
    page.getByRole('button', { name: 'Explore Brooklyn Bridge Park, 2 memories' }),
  ).toBeVisible()
  await expect(summary).toHaveText('Showing 3 of 8 memories across 2 places')
  await page.getByLabel('Search places or tags').fill('night')
  await expect(summary).toHaveText('Showing 1 of 8 memories at 1 place')
  await page.getByLabel('Search places or tags').fill('no such place')
  await expect(summary).toHaveText('Showing 0 of 8 memories')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(summary).toHaveText('8 memories across 7 places')
})

test('a visitor can open an editorial memory, bookmark a place and find it after reload', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Explore New York' })).toBeVisible()
  await page.getByRole('button', { name: 'Save The Ramble' }).click()
  await expect(page.getByRole('link', { name: 'Saved (1)', exact: true })).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: 'Saved to your collection.' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'View saved', exact: true }).click()
  await expect(page).toHaveURL(/#\/saved$/)
  await expect(page.getByText(/stored in this browser/i)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('status', { name: 'Collection size' })).toHaveText(
    '1 memory at 1 place',
  )
  await page.getByRole('link', { name: 'Autumn at the lake' }).click()
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Julian Lupyan')
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
})

test('bookmarks from the original reading list can still be removed', async ({ page }) => {
  await page.goto('/#/saved')
  await page.evaluate(() => localStorage.setItem('reading', JSON.stringify(['pond', 'bridge'])))
  await page.reload()
  await page.getByRole('button', { name: 'Unsave The Ramble' }).click()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Between the cables' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Autumn at the lake' })).toBeHidden()
})
