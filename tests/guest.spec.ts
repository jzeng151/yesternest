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
test('editing details keeps the original photo and deleting removes the visit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture' }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Place', { exact: true })).toBeVisible()
  await dialog.getByLabel('Place', { exact: true }).fill('Brooklyn Bridge Park')
  await dialog.getByRole('textbox', { name: 'Note', exact: true }).fill('Waves and gulls')
  await dialog.getByLabel('Panorama', { exact: true }).check()
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  const view = page.getByRole('region', { name: 'Panorama' })
  await expect(view).toBeVisible()
  const scrollLeft = () => view.evaluate((el) => el.scrollLeft)
  await expect.poll(scrollLeft).not.toBe(0) // Wait for the photo to center on load.
  const before = await scrollLeft()
  await view.press('ArrowRight')
  await expect.poll(scrollLeft).toBeGreaterThan(before)
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await expect(dialog.getByRole('textbox', { name: 'Note', exact: true })).toHaveValue(
    'Waves and gulls',
  )
  await dialog.getByRole('button', { name: 'Delete memory' }).click()
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect(page.getByText('Your journal is empty')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Your journal is empty')).toBeVisible()
})

test('editing an older memory keeps the journal in capture order before and after reload', async ({
  page,
}) => {
  await page.goto('/')
  const back = page.getByRole('button', { name: 'Back', exact: true })
  async function title(value: string) {
    await page.getByRole('button', { name: 'Journal', exact: true }).click()
    await page.getByRole('textbox', { name: 'Title' }).fill(value)
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await back.click()
  }
  for (const name of ['Older', 'Newer']) {
    await page.getByRole('button', { name: 'Capture' }).click()
    await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
    await title(name)
  }
  const cards = page.getByRole('main').getByRole('button')
  await expect(cards).toHaveText(['Newer', 'Older'])
  await page.getByRole('button', { name: 'Older' }).click()
  await title('Older edited')
  await expect(cards).toHaveText(['Newer', 'Older edited'])
  await page.reload()
  await expect(cards).toHaveText(['Newer', 'Older edited'])
})

test('a populated journal never flashes the empty state while loading', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture' }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const card = page.getByRole('button', { name: 'Untitled memory' })
  await expect(card).toBeVisible()

  // Observe from the first render; a post-load assertion alone can miss the flash.
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.innerText.includes('Your journal is empty')) performance.mark('empty')
    }).observe(document, { childList: true, subtree: true })
  })
  await page.reload()
  await expect(card).toBeVisible()
  expect(await page.evaluate(() => performance.getEntriesByName('empty', 'mark').length)).toBe(0)
})
