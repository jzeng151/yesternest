import { test, expect } from '@playwright/test'

test('different bookmarks saved in two open tabs survive together', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto('/'), other.goto('/')])
  const pond = page.getByRole('button', { name: 'Save The Ramble', exact: true })
  const bridge = other.getByRole('button', { name: 'Save Brooklyn Bridge', exact: true })
  await Promise.all([expect(pond).toBeVisible(), expect(bridge).toBeVisible()])
  await Promise.all([pond.click(), bridge.click()])

  await page.getByRole('link', { name: 'Saved (2)', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Autumn at the lake' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Between the cables' })).toBeVisible()
  await other.getByRole('button', { name: 'Unsave The Ramble' }).click()
  await expect(page.getByRole('link', { name: 'Saved (1)', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Autumn at the lake' })).toBeHidden()
  await expect(page.getByRole('link', { name: 'Between the cables' })).toBeVisible()
})

test('a stale editor cannot restore a memory deleted in another tab', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture' }).click()
  await page.getByLabel('Choose photo').setInputFiles('public/photos/river.webp')
  await page.getByRole('button', { name: 'Journal', exact: true }).click()
  const draft = page.getByRole('textbox', { name: 'Title' })
  await draft.fill('Stale edit')

  const other = await context.newPage()
  await other.goto(page.url())
  await other.getByRole('button', { name: 'Journal', exact: true }).click()
  await other.getByRole('button', { name: 'Delete memory' }).click()
  await other.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect(other.getByText('Your journal is empty')).toBeVisible()

  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('alert')).toContainText('deleted')
  await expect(draft).toHaveValue('Stale edit')
  await other.reload()
  await expect(other.getByText('Your journal is empty')).toBeVisible()
})
