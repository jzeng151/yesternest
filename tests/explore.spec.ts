import { test, expect } from '@playwright/test'
test('a visitor can open an editorial memory, bookmark a place and find it after reload', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Explore New York' })).toBeVisible()
  await page.getByRole('button', { name: 'Save The Ramble' }).click()
  await page.getByRole('link', { name: 'Saved' }).click()
  await page.reload()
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
