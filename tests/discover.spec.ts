import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('share selected content, discover it on the map and withdraw it independently', async ({
  page,
  browser,
  baseURL,
}) => {
  const username = 'u' + randomUUID().slice(0, 8)
  await page.request.post('/api/register', {
    headers: { 'X-Yesternest': username },
    data: { username, password: randomUUID() },
  })
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture', exact: true }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/pond.webp')
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  await page.getByRole('textbox', { name: 'Note' }).fill('Never public')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByRole('button', { name: 'Save to account' }).click()
  await page.getByText('Saved to your account.').waitFor()
  await expect(page.getByRole('button', { name: 'Share' })).toBeVisible()
  await page.getByRole('button', { name: 'Share' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Public title').fill('Light on the lake')
  await dialog
    .getByRole('combobox', { name: 'Public place', exact: true })
    .selectOption('Central Park')
  await dialog.getByLabel('Search tags').fill('golden-hour')
  await dialog.getByRole('button', { name: 'Golden hour', exact: true }).click()
  await dialog.getByLabel('Search tags').fill('Mirror lake')
  await dialog.getByLabel('Search tags').press('Enter')
  await expect(dialog.getByRole('button', { name: /Create.*Mirror lake/ })).toBeVisible()
  await dialog.getByRole('button', { name: /Create.*Mirror lake/ }).click()
  await dialog.getByLabel('Search tags').fill('mirror-lake')
  await expect(dialog.getByRole('button', { name: /Create/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Preview' }).click()
  await expect(dialog).not.toContainText('Never public')
  // The publish can succeed on the server even when its response is lost.
  await page.route(
    '**/api/memories/*/publish',
    async (route) => {
      const committed = await route.fetch()
      expect(committed.status()).toBe(201)
      await route.abort('connectionreset')
    },
    { times: 1 },
  )
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click()
  const link = dialog.getByRole('link', { name: 'View public memory' })
  await expect(link).toBeVisible()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  const href = await link.evaluate((a: HTMLAnchorElement) => a.href)
  const guest = await browser.newPage({ baseURL })
  await guest.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await guest.goto(href)
  await expect(guest.getByRole('heading', { name: 'Light on the lake' })).toBeVisible()
  await guest.getByRole('button', { name: 'Journal', exact: true }).click()
  await expect(guest.getByRole('dialog')).not.toContainText('Never public')
  await guest.keyboard.press('Escape')
  await guest.getByRole('button', { name: 'Back', exact: true }).click()
  await guest.getByLabel('Search places or tags').fill('mirror lake')
  await expect(guest.getByRole('link', { name: 'Light on the lake' })).toBeVisible()
  await guest.getByRole('button', { name: 'Map', exact: true }).click()
  await guest.getByRole('button', { name: 'Explore Central Park' }).click()
  const visit = guest.getByRole('link', { name: 'Light on the lake' })
  await visit.click()
  await expect(guest.getByRole('heading', { name: 'Light on the lake' })).toBeVisible()
  const feed = guest.waitForResponse('**/api/stories')
  await guest.getByRole('button', { name: 'Back', exact: true }).click()
  await feed
  await expect(guest.getByLabel('Search places or tags')).toHaveValue('mirror lake')
  await expect(guest.getByRole('button', { name: 'Show all' })).toBeVisible()
  await expect(visit).toBeVisible()
  await page.route(
    '**/api/memories/*/publish?version=*',
    async (route) => {
      const removed = await route.fetch()
      expect(removed.status()).toBe(204)
      await route.abort('connectionreset')
    },
    { times: 1 },
  )
  await dialog.getByRole('button', { name: 'Unpublish' }).click()
  await expect(dialog).toBeHidden()
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await guest.route('**/api/stories', async (route) => {
    await held
    await route.abort()
  })
  await visit.click()
  await expect(guest.getByRole('heading', { name: 'Opening memory…' })).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Light on the lake' })).toHaveCount(0)
  release()
  await expect(guest.getByRole('heading', { name: 'Could not load this memory.' })).toBeVisible()
  await expect(guest.getByRole('heading', { name: 'Light on the lake' })).toHaveCount(0)
  await expect(guest.getByRole('button', { name: 'Journal', exact: true })).toHaveCount(0)
  await guest.getByRole('link', { name: 'Explore New York' }).click()
  await expect(guest.getByLabel('Search places or tags')).toHaveValue('mirror lake')
  await expect(guest.getByRole('button', { name: 'Map', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(visit).toHaveCount(0)
  await guest.goto('/#/visit/pond')
  await expect(guest.getByRole('heading', { name: 'Autumn at the lake' })).toBeVisible()
  await guest.unroute('**/api/stories')
  await guest.goto(href)
  await expect(guest.getByText('This memory is unavailable.')).toBeVisible()
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  await guest.close()
})
