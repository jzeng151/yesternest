import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

async function original(page: Page) {
  const username = 'u' + randomUUID().slice(0, 8)
  const headers = { 'X-Yesternest': username }
  const id = randomUUID()
  const registered = await page.request.post('/api/register', {
    headers,
    data: { username, password: randomUUID() },
  })
  expect(registered.status()).toBe(201)
  const image = await sharp('public/photos/pond.webp').resize(200).toBuffer()
  const saved = await page.request.put('/api/memories/' + id, {
    headers,
    data: {
      title: 'Private lake',
      place: '',
      note: '',
      period: '',
      wide: false,
      saved: 1,
      image: image.toString('base64'),
    },
  })
  expect(saved.status()).toBe(201)
  await page.context().route('https://tile.openstreetmap.org/**', (route) => route.abort())
  return { id, headers, path: '/api/memories/' + id + '/publish' }
}

async function draft(page: Page, id: string, kind: 'pin' | 'area') {
  await page.goto('/#/account/' + id)
  return preview(page, kind)
}

async function preview(page: Page, kind: 'pin' | 'area') {
  await page.getByRole('button', { name: 'Share' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Public title').fill('Lake')
  await dialog.getByLabel('Location precision').selectOption(kind)
  await dialog.getByLabel('Public label').fill('Lakeside')
  await dialog.locator('[aria-label="Public position"]').click()
  await dialog.getByRole('button', { name: 'Preview' }).click()
  return dialog
}

test('a competing exact pin is not mistaken for this draft or republished after withdrawal', async ({
  page,
}) => {
  const { id, path } = await original(page)
  const other = await page.context().newPage()
  const delayed = await draft(page, id, 'area')
  const first = await draft(other, id, 'pin')
  const conflict = await draft(await page.context().newPage(), id, 'area')
  const offline = await page.context().newPage()
  const disconnected = await draft(offline, id, 'area')
  await offline.route(path, (route) => route.abort('connectionreset'), { times: 1 })
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    path,
    async (route) => {
      await held
      await route.continue()
    },
    { times: 1 },
  )
  const sent = page.waitForRequest(path)
  await delayed.getByRole('button', { name: 'Publish', exact: true }).click()
  await sent
  await first.getByRole('button', { name: 'Publish', exact: true }).click()
  const link = await first
    .getByRole('link', { name: 'View public memory' })
    .evaluate((a: HTMLAnchorElement) => a.href)
  for (const competing of [conflict, disconnected]) {
    await competing.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(competing.getByRole('link', { name: 'View public memory' })).toHaveAttribute(
      'href',
      link,
    )
    await expect(competing.getByRole('alert')).toContainText(/different version.*exact pin/i)
    await expect(competing).not.toContainText('This version is public.')
  }
  await first.getByRole('button', { name: 'Unpublish' }).click()
  await expect(first).toBeHidden()
  const response = page.waitForResponse(path)
  release()
  expect((await response).status()).toBe(409)
  await expect(delayed.getByRole('alert')).toContainText(/withdrawn|unpublished/)
  await expect(delayed.getByRole('button', { name: 'Publish', exact: true })).toHaveCount(0)
  expect(await (await page.request.get('/api/publications')).json()).toEqual([])
})

test('a lost acknowledgement before commit stays unresolved until a matching status check', async ({
  page,
}) => {
  const { id, path, headers } = await original(page)
  const dialog = await draft(page, id, 'area')
  await page.route(path, (route) => route.abort('connectionreset'), { times: 1 })
  const sent = page.waitForRequest(path)
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click()
  const data = (await sent).postDataJSON()
  await expect(dialog.getByRole('alert')).toContainText(/may still become public/i)
  await expect(dialog.getByRole('button', { name: 'Publish', exact: true })).toHaveCount(0)
  await page.route(path, (route) => route.abort(), { times: 1 })
  await dialog.getByRole('button', { name: 'Check status' }).click()
  await expect(dialog.getByRole('alert')).toContainText(/sharing status unknown/i)
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(dialog.getByRole('alert')).toContainText(/may still become public/i)
  const commit = await page.request.post(path, { headers, data })
  expect(commit.status()).toBe(201)
  const current = await commit.json()
  await dialog.getByRole('button', { name: 'Check status' }).click()
  await expect(dialog.getByRole('link', { name: 'View public memory' })).toHaveAttribute(
    'href',
    new RegExp(current.id + '$'),
  )
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Unpublish' }).click()
  await expect(dialog).toBeHidden()

  // An upload that never arrives must not leave the owner stuck in limbo.
  const another = await draft(page, id, 'area')
  await page.route(path, (route) => route.abort('connectionreset'), { times: 1 })
  const dropped = page.waitForRequest(path)
  await another.getByRole('button', { name: 'Publish', exact: true }).click()
  const late = (await dropped).postDataJSON()
  await another.getByRole('button', { name: 'Cancel pending publication' }).click({ timeout: 3000 })
  await expect(another).toBeHidden()
  expect((await page.request.post(path, { headers, data: late })).status()).toBe(409)
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(dialog.getByLabel('Public title')).toBeVisible()
})

test('a stale acknowledgement cannot clear a newer pending publication', async ({ page }) => {
  const { id, path, headers } = await original(page)
  const dialog = await draft(page, id, 'pin')
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  let report!: (status: number) => void
  const committed = new Promise<number>((resolve) => (report = resolve))
  let first = true
  await page.route(path, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    if (!first) return route.abort('connectionreset')
    first = false
    const response = await route.fetch()
    report(response.status())
    await held
    await route.fulfill({ response })
  })
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click()
  expect(await committed).toBe(201)

  // Unmount the publisher without discarding the in-flight fetch.
  await page.evaluate(() => (location.hash = '/journal'))
  await expect(page.getByRole('heading', { name: 'My journal' })).toBeVisible()
  await page.evaluate((id) => (location.hash = '/account/' + id), id)
  await page.getByRole('button', { name: 'Share' }).click()
  await dialog.getByRole('button', { name: 'Unpublish' }).click()
  await expect(dialog).toBeHidden()

  await preview(page, 'area')
  const sent = page.waitForRequest(path)
  const checked = page.waitForRequest('/api/stories')
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click()
  const { revision, submissionId } = (await sent).postDataJSON()
  const key = 'publishing:' + headers['X-Yesternest'] + ':' + id
  const marker = () => page.evaluate((key) => sessionStorage.getItem(key), key)
  await expect(dialog.getByRole('alert')).toContainText(/may still become public/i)
  await checked
  expect(await marker()).toBe(revision + ':' + submissionId)

  // The refresh follows the old POST's acknowledgement and marker cleanup.
  const refreshed = page.waitForRequest('/api/stories')
  release()
  await refreshed
  expect(await marker()).toBe(revision + ':' + submissionId)
  const status = page.waitForResponse(path)
  await dialog.getByRole('button', { name: 'Check status' }).click()
  await status
  await expect(dialog.getByRole('alert')).toContainText(/may still become public/i)
  await expect(dialog.getByRole('button', { name: 'Cancel pending publication' })).toBeVisible()
})
