import { expect, test } from '@playwright/test'

test('Experience this turns the selected memory into a plan and keeps the chat usable on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 810 })
  await page.goto('/#/visit/coney')
  const answer = page.waitForResponse('**/api/brain')
  await page.getByRole('button', { name: 'Experience this' }).click({ timeout: 2500 })
  const plan = await (await answer).json()
  expect(plan.photo).toBe('/photos/coney.webp')
  await expect(page.getByText(/GROUP/).first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
