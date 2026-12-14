import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('feed and map links include both the visible memory and place names', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.goto('/')
  for (const view of ['Feed', 'Map']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    await page.getByRole('link', { name: /Autumn at the lake/ }).waitFor()
    const audit = await new AxeBuilder({ page })
      .withRules(['label-content-name-mismatch'])
      .analyze()
    expect(
      audit.violations.map((v) => v.id),
      view,
    ).toEqual([])
    await expect(page.getByRole('link', { name: /Autumn at the lake.*The Ramble/ })).toBeVisible()
  }
})
