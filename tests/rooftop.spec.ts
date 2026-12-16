import { expect, test } from '@playwright/test'

test('the rooftop leads straight to NYC memories, not to a separate demo', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    "Yesterday's memories. Tomorrow's plans.",
  )
  await expect(page.getByRole('img', { name: /Twig and a friend/ })).toBeVisible()
  await page.getByRole('button', { name: 'Explore nearby' }).click()
  const results = page.getByRole('heading', { name: 'Explore New York' })
  await expect(results).toBeFocused()
  await expect(results).toBeInViewport()
  await page.getByRole('button', { name: 'Parks', exact: true }).click()
  await page.getByRole('link', { name: /Autumn at the lake/ }).click()
  await expect(page).toHaveURL(/#\/visit\/pond$/)
  await expect(page.getByRole('button', { name: 'Experience this' })).toBeVisible()
})

test('finding a group asks for a real offer without reserving a seat', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Find a group' }).click()
  const input = page.getByRole('textbox', { name: 'Message' })
  await expect(input).toBeFocused()
  await expect(input).toBeInViewport()
  await page.getByRole('button', { name: 'Sunset in Brooklyn' }).click()
  const conversation = page.getByRole('log')
  await expect(conversation).toContainText('GROUP')
  await page.getByRole('button', { name: 'Check for a group' }).click()
  await expect(conversation).toContainText('Not joined.')
  await expect(conversation).toContainText(/Reply (CREATE|JOIN)/)
})

test('a second tab cannot switch the outing under the group button', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sunset in Brooklyn' }).click()
  const check = page.getByRole('button', { name: 'Check for a group' })
  await expect(check).toBeVisible()
  const other = await context.newPage()
  await other.goto('/#/visit/coney')
  await other.getByRole('button', { name: 'Experience this' }).click()
  await expect(other.getByRole('log')).toContainText('GROUP')
  await check.click()
  await expect(page.getByRole('log')).toContainText('This plan is no longer current')
  await expect(page.getByRole('log')).not.toContainText('Not joined.')
  await other.getByRole('button', { name: 'Check for a group' }).click()
  await expect(other.getByRole('log')).toContainText(/Not joined.*Coney Island/)
})

test('a fresh tab cannot confirm an offer another tab replaced', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sunset in Brooklyn' }).click()
  await expect(page.getByRole('log')).toContainText('GROUP')

  const fresh = await context.newPage()
  await fresh.goto('/')
  const message = fresh.getByRole('textbox', { name: 'Message' })
  await message.fill('GROUP')
  await message.press('Enter')
  await expect(fresh.getByRole('log')).toContainText(/Not joined.*Brooklyn Bridge Park/)
  await expect(fresh.getByRole('button', { name: 'Check for a group' })).toHaveCount(0)

  await page.goto('/#/visit/coney')
  await page.getByRole('button', { name: 'Experience this' }).click()
  await page.getByRole('button', { name: 'Check for a group' }).click()
  await expect(page.getByRole('log')).toContainText(/Not joined.*Coney Island/)
  await message.fill('CREATE')
  await message.press('Enter')
  await expect(fresh.getByRole('log')).toContainText('This plan is no longer current')
  await expect(fresh.getByRole('log')).not.toContainText('Created.')
})

test('landscape navigation leaves room for both the reply field and the group action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const plan = page.getByRole('button', { name: 'Find a group' })
  const input = page.getByRole('textbox', { name: 'Message' })
  const check = page.getByRole('button', { name: 'Check for a group' })
  await plan.click()
  await page.getByRole('button', { name: 'Sunset in Brooklyn' }).click()
  await expect(check).toBeVisible()
  for (const width of [667, 760, 780]) {
    if (width !== 667) {
      await page.setViewportSize({ width, height: 360 })
      await plan.click()
    }
    await expect(input).toBeFocused()
    const nav = await page.getByRole('navigation').boundingBox()
    for (const target of [input, check]) {
      const box = await target.boundingBox()
      expect(box!.y).toBeGreaterThanOrEqual(0)
      expect(box!.y + box!.height).toBeLessThanOrEqual(nav!.y)
    }
    await page.keyboard.press('Shift+Tab')
    await expect(check).toBeFocused()
  }
})
