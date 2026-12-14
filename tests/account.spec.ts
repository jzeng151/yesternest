import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
async function register(page: Page) {
  const username = 'user' + randomUUID().slice(0, 8),
    password = randomUUID()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Create account' }).click()
  await dialog.getByLabel('Username', { exact: true }).fill(username)
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Register' }).click()
  await expect(dialog).toBeHidden()
  return { username, password }
}
test('a private transfer survives a lost response and is accessible only to its owner', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture', exact: true }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  const backup = page.getByRole('button', { name: 'Save to account' })
  await expect(backup).toBeVisible()
  await backup.click()
  await page.keyboard.press('Escape')
  await page.reload()
  await backup.click()
  const account = await register(page)
  const id = page.url().split('/').at(-1)
  await page.route(
    '**/api/memories/' + id,
    async (route) => {
      const res = await route.fetch()
      expect(res.ok()).toBeTruthy()
      await route.abort('connectionreset')
    },
    { times: 1 },
  )
  await backup.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.reload()
  await expect(backup).toBeVisible()
  // Even an acknowledged retry must not drop the original on a bad photo read-back.
  let photoOwner: string | undefined
  await page.route(
    '**/api/memories/' + id + '/photo',
    async (route) => {
      photoOwner = route.request().headers()['x-yesternest']
      await route.fulfill({ path: 'public/photos/bridge.webp', contentType: 'image/webp' })
    },
    { times: 1 },
  )
  await backup.click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(photoOwner).toBe(account.username)
  await page.reload()
  await expect(page.getByText('Saved in this browser only.')).toBeVisible()
  await backup.click()
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  const other = await browser.newPage({ baseURL })
  await other.goto('/#/journal')
  expect((await other.request.get('/api/memories/' + id + '/photo')).status()).toBe(401)
  await other.getByRole('button', { name: 'Sign in', exact: true }).click()
  await register(other)
  expect((await other.request.get('/api/memories/' + id + '/photo')).status()).toBe(404)
  const third = await browser.newPage({ baseURL })
  await third.goto('/#/journal')
  await third.getByRole('button', { name: 'Sign in', exact: true }).click()
  await third.getByLabel('Username', { exact: true }).fill(account.username)
  await third.getByLabel('Password', { exact: true }).fill(account.password)
  await third.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click()
  const memory = third.getByRole('button', { name: 'Untitled memory', exact: true })
  await expect(memory).toHaveCount(1)
  await memory.click()
  await expect(third.getByRole('img', { name: 'Untitled memory' })).toBeVisible()
  await third.close()
  await other.close()
})

// Hold a real list response after the PUT committed, not the upload itself.
async function pendingConfirmation(page: Page) {
  await page.goto('/#/journal')
  await page.getByRole('button', { name: 'Capture' }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  const save = page.getByRole('button', { name: 'Save to account' })
  await save.click()
  const { username } = await register(page)
  await expect(save).toHaveText(`Save to @${username}`)
  let resume: (() => Promise<void>) | undefined
  await page.route(
    '**/api/memories',
    async (route) => {
      const response = await route.fetch()
      expect(response.ok()).toBeTruthy()
      resume = async () => {
        const received = page.waitForResponse('**/api/memories')
        await route.fulfill({ response })
        await (await received).finished()
      }
    },
    { times: 1 },
  )
  await save.click()
  await expect.poll(() => !!resume).toBe(true)
  return { resume: resume!, localURL: page.url(), save }
}

test('Back during a transfer leaves the browser copy and does not reopen the viewer', async ({
  page,
  context,
}) => {
  const { resume, localURL } = await pendingConfirmation(page)
  await expect(page.getByRole('button', { name: 'Journal', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/#\/journal$/)
  await resume()
  const fresh = await context.newPage()
  await fresh.goto(localURL)
  await expect(fresh.getByText('Saved in this browser only.')).toBeVisible()
  await expect(page).toHaveURL(/#\/journal$/)
})

test('a late transfer cannot restore the previous account after another tab switches users', async ({
  page,
  context,
}) => {
  const { resume, localURL, save } = await pendingConfirmation(page)
  const other = await context.newPage()
  await other.goto('/#/journal')
  await other.getByRole('button', { name: 'Account', exact: true }).click()
  await other.getByRole('button', { name: 'Sign out' }).click()
  await expect(save).toHaveText('Save to account')
  await other.getByRole('button', { name: 'Sign in' }).click()
  const { username } = await register(other)
  await expect(save).toHaveText(`Save to @${username}`)
  await resume()
  await other.goto(localURL)
  await other.reload()
  await expect(other.getByText('Saved in this browser only.')).toBeVisible()
  await expect(page).toHaveURL(localURL)
  await expect(save).toHaveText(`Save to @${username}`)
  await expect(page.getByRole('button', { name: 'Journal', exact: true })).toBeEnabled()
})
