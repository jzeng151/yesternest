import { test, expect } from '@playwright/test'

test('a guest can capture a photo and reopen it after leaving immediately', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Capture', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Capture', exact: true }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  await expect(page.getByText('Saved in this browser only.', { exact: false })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('img', { name: 'Untitled memory' })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Untitled memory', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Journal', exact: true })).toBeVisible()
})
