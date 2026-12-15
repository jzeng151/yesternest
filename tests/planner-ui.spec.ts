import { test, expect } from '@playwright/test'

test('the iPhone text button prefills START using the event guide URL format', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    }),
  )
  const number = '+1212' + '5550199'
  await page.route('**/api/health', (route) => route.fulfill({ json: { ok: true, number } }))
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Text START/ })).toHaveAttribute(
    'href',
    `sms:${number}?&body=START`,
  )
})

test('a guest can send START and ask a follow-up without SMS or an account', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { ok: true, number: null } }))
  await page.route('**/api/turns', (route) => route.fulfill({ json: { turns: [] } }))
  const sent: unknown[] = []
  await page.route('**/api/brain', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({
      json:
        sent.length === 1
          ? { reply: 'Which borough?' }
          : { reply: 'Try the East River.', photo: '/photos/river.webp' },
    })
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Explore New York' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'START', exact: true })).toBeVisible()
  await expect(page.locator('a[href^="sms:"]')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const find = page.getByRole('button', { name: 'Find a group' })
  await expect(find).toBeInViewport()
  await find.click()
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeFocused()
  expect(sent).toEqual([])
  const message = await page.getByRole('textbox', { name: 'Message' }).boundingBox()
  const nav = await page.getByRole('navigation').boundingBox()
  expect(message!.y + message!.height).toBeLessThanOrEqual(nav!.y)
  await page.getByRole('button', { name: 'START', exact: true }).click()
  const log = page.getByRole('log')
  await expect(log).toContainText('Which borough?')
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Brooklyn at sunset')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(log).toContainText('Try the East River.')
  await expect(log.getByRole('img')).toHaveAttribute('src', '/photos/river.webp')
  expect(sent).toEqual([{ message: 'START' }, { message: 'Brooklyn at sunset' }])
  await expect(page.getByText(/Browser only/i)).toBeVisible()
  await expect(page.getByText(/No requests yet/)).toBeVisible()
})

test('a story request keeps its title and destination through a retry', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const sent: unknown[] = []
  await page.route('**/api/health', (route) =>
    route.fulfill({ json: { ok: true, number: '+12125550199', ai: true } }),
  )
  await page.route('**/api/turns', (route) =>
    route.fulfill({
      json: {
        turns: [{ input: 'Outing request', reply: 'Plan sent', at: '2026-11-20T08:00:00Z' }],
      },
    }),
  )
  await page.route('**/api/brain', (route) => {
    sent.push(route.request().postDataJSON())
    return sent.length === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: { reply: 'Meet at the boardwalk.' } })
  })
  await page.goto('/#/visit/coney')
  await page.getByRole('button', { name: 'Experience this' }).click()
  const log = page.getByRole('log')
  await expect(log).toContainText('Experience this: The end of the boardwalk')
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeFocused()
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(log).toContainText('Meet at the boardwalk.')
  const payload = { message: 'Experience this', storyId: 'coney' }
  expect(sent).toEqual([payload, payload])
  await expect(page.getByRole('link', { name: /Text START/ })).toHaveAttribute(
    'href',
    'sms:+12125550199?body=START',
  )
  await expect(page.getByText(/Nebius/)).toBeVisible()
  const summaries = page.getByRole('region', { name: /Privacy-safe summaries/i })
  await expect(summaries).toContainText('Plan sent')
  await expect(summaries).not.toContainText('boardwalk')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
