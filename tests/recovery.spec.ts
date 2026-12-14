import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function register(page: Page) {
  const data = { username: 'user' + randomUUID().slice(0, 8), password: randomUUID() }
  const headers = { 'X-Yesternest': 'guest' }
  expect((await page.request.post('/api/register', { headers, data })).status()).toBe(201)
  return data
}

async function capture(page: Page) {
  await button(page, 'Capture').click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  await expect(button(page, 'Save to account')).toBeVisible()
}

test('a failed library read after login still shows the account and permits sign out', async ({
  page,
}) => {
  const { username, password } = await register(page)
  const headers = { 'X-Yesternest': username }
  expect((await page.request.post('/api/logout', { headers })).ok()).toBeTruthy()
  await page.goto('/#/journal')
  await button(page, 'Sign in').click()
  await page.route('**/api/memories', (route) => route.abort())
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Username', { exact: true }).fill(username.toUpperCase())
  await dialog.getByLabel('Password', { exact: true }).fill(password)
  await dialog.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(/memories|library/i)
  await button(page, 'Account').click()
  await expect(dialog).toContainText(username)
  await button(page, 'Sign out').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await expect(page.getByRole('alert')).toBeHidden()
})

test('a lost logout response clears private views across tabs without dropping a browser draft', async ({
  page,
  context,
}) => {
  await register(page)
  await page.goto('/#/journal')
  await capture(page)
  await button(page, 'Journal').click()
  await page.getByRole('textbox', { name: 'Title' }).fill('Private river')
  await button(page, 'Save changes').click()
  await expect(page.getByRole('heading', { name: 'Private river' })).toBeVisible()
  const guestViewer = await context.newPage()
  await guestViewer.goto(page.url())
  await expect(guestViewer.getByText('Saved in this browser only.')).toBeVisible()
  await expect(guestViewer.getByRole('heading', { name: 'Private river' })).toBeVisible()
  const editor = await context.newPage()
  await editor.goto('/#/journal')
  await capture(editor)
  await button(editor, 'Journal').click()
  const draft = editor.getByRole('textbox', { name: 'Note' })
  await draft.fill('Still writing this')
  await button(page, 'Save to account').click()
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  const viewer = await context.newPage()
  await viewer.goto(page.url())
  await expect(viewer.getByText('Saved to your account.')).toBeVisible()
  await button(page, 'Back').click()
  await page.route('**/api/logout', async (route) => {
    expect((await route.fetch()).status()).toBe(204)
    await route.abort('connectionreset')
  })
  await button(page, 'Account').click()
  await button(page, 'Sign out').click()
  for (const tab of [page, viewer, guestViewer]) {
    await expect(tab.getByText('Private river')).toBeHidden()
    await expect(button(tab, 'Sign in')).toBeVisible()
    await expect(tab.getByText('Saved to your account.')).toBeHidden()
    await expect(tab.getByText('· Account')).toBeHidden()
  }
  await expect(draft).toHaveValue('Still writing this')
  await button(editor, 'Save changes').click()
  await expect(editor.getByRole('dialog')).toBeHidden()
  await expect(button(editor, 'Save to account')).toHaveText('Save to account')
  await editor.reload()
  await button(editor, 'Journal').click()
  await expect(draft).toHaveValue('Still writing this')
})

test('a stale viewer cannot upload a browser entry edited or deleted in another tab', async ({
  page,
  context,
}) => {
  await register(page)
  await page.goto('/#/journal')
  await capture(page)
  const other = await context.newPage()
  await other.goto(page.url())
  await button(other, 'Journal').click()
  await other.getByRole('textbox', { name: 'Note' }).fill('Newer note')
  await button(other, 'Save changes').click()
  await expect(other.getByRole('dialog')).toBeHidden()

  const uploads: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'PUT') uploads.push(request.url())
  })
  await button(page, 'Save to account').click()
  await expect(page.getByRole('alert')).toContainText(/changed/i)
  expect(uploads).toEqual([])
  await page.reload()
  await expect(button(page, 'Save to account')).toBeVisible()
  // Simulate a different file with the same metadata, size and MIME type.
  await other.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('yesternest')
        open.onsuccess = () => {
          const db = open.result
          const tx = db.transaction('memories', 'readwrite')
          const store = tx.objectStore('memories')
          const read = store.get(location.hash.split('/').at(-1)!)
          read.onsuccess = () => {
            const { photo } = read.result
            const replacement = new Blob(['X', photo.slice(1)], { type: photo.type })
            store.put({ ...read.result, photo: replacement })
          }
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(tx.error)
          db.close()
        }
        open.onerror = () => reject(open.error)
      }),
  )
  // Saving unchanged details from the old view must not put its stale photo back.
  await button(other, 'Journal').click()
  await button(other, 'Save changes').click()
  await expect(other.getByRole('dialog')).toBeHidden()
  await button(page, 'Save to account').click()
  await expect(page.getByRole('alert')).toContainText(/changed/i)
  expect(uploads).toEqual([])
  await button(other, 'Journal').click()
  await button(other, 'Delete memory').click()
  await button(other, 'Confirm deletion').click()
  await expect(other.getByText('Your journal is empty')).toBeVisible()
  await button(page, 'Save to account').click()
  await expect(page.getByRole('alert')).toContainText(/deleted/i)
  expect(uploads).toEqual([])
  expect(await (await page.request.get('/api/memories')).json()).toEqual([])
})

test('a matching ID is not confirmation if the saved details differ', async ({ page }) => {
  await register(page)
  await page.goto('/#/journal')
  await capture(page)
  await page.route(
    '**/api/memories',
    async (route) => {
      const response = await route.fetch()
      const [entry] = await response.json()
      await route.fulfill({ response, json: [{ ...entry, saved: entry.saved + 1 }] })
    },
    { times: 1 },
  )
  await button(page, 'Save to account').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Saved in this browser only.')).toBeVisible()
  await button(page, 'Save to account').click()
  await expect(page.getByText('Saved to your account.')).toBeVisible()
  expect(await (await page.request.get('/api/memories')).json()).toHaveLength(1)
})
