import { expect, test } from '@playwright/test'

test('the rooftop plays silently with only the two outing actions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const rooftop = page.getByRole('region', { name: 'Meet Twig' })
  await expect(rooftop.getByRole('img', { name: /Twig and a friend/ })).toBeVisible()
  await expect(rooftop.getByRole('button')).toHaveText(['Explore nearby', 'Find a group'])
  await expect(rooftop.locator('audio')).toHaveCount(0)
})

test('the second pigeon flies in immediately to an already furnished nest', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const scene = page.getByRole('img', { name: /Twig and a friend/ })
  const frames = await scene.evaluate((svg) => {
    const tracks = svg.getAnimations({ subtree: true })
    const position = (item: Element) => {
      const { x, y } = item.getBoundingClientRect()
      return [Math.round(x), Math.round(y)]
    }
    const items = svg.querySelectorAll(
      '.stick, #twig-coffee > path:first-of-type, #twig-coney, #twig-farecard > path:first-of-type, #twig-token',
    )
    const frame = (time: number) => {
      for (const track of tracks) {
        track.pause()
        track.currentTime = time
      }
      return {
        friend: position(svg.querySelector('.arrival')!)[0],
        nest: Array.from(items, position),
      }
    }
    return [frame(0), frame(500), frame(5000)]
  })
  const [start, incoming, end] = frames
  expect(start.nest).toHaveLength(6)
  expect(start.nest).toEqual(end.nest)
  expect(incoming.nest).toEqual(end.nest)
  expect(incoming.friend).toBeLessThan(start.friend)
  expect(end.friend).toBeLessThan(incoming.friend)
})

test('the intro plays once, then only small details keep moving until refresh', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const rooftop = page.getByRole('region', { name: 'Meet Twig' })
  const scene = rooftop.getByRole('img', { name: /Twig and a friend/ })
  const intro = () => scene.locator('.arrival').evaluate((el) => el.getAnimations().length)
  await expect.poll(intro).toBe(1)
  const duration = await scene.evaluate((svg) =>
    Math.max(
      ...svg
        .getAnimations({ subtree: true })
        .map((a) => Number(a.effect!.getComputedTiming().endTime)),
    ),
  )
  expect(duration).toBe(5000)
  await expect.poll(intro, { timeout: 7000 }).toBe(0)
  const details = () =>
    rooftop.evaluate((el) =>
      ['.steam', '.gulls', '.scoot .eye', '.arrival .eye'].every((selector) =>
        el
          .querySelector(selector)!
          .getAnimations({ subtree: true })
          .some((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity),
      ),
    )
  await expect.poll(details).toBe(true)
  await expect(rooftop.getByRole('button')).toHaveCount(2)
  await page.getByRole('button', { name: 'Capture', exact: true }).click()
  await expect.poll(details).toBe(false)
  await page.keyboard.press('Escape')
  await expect.poll(details).toBe(true)
  await page.getByRole('link', { name: 'My journal' }).click()
  await expect(scene).not.toBeAttached()
  await page.getByRole('link', { name: 'Explore', exact: true }).click()
  await expect.poll(details).toBe(true)
  expect(await intro()).toBe(0)
  await page.reload()
  await expect.poll(intro).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect
    .poll(() => rooftop.evaluate((el) => el.getAnimations({ subtree: true }).length))
    .toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(details).toBe(true)
  expect(await intro()).toBe(0)
})

test('reduced motion starts with the finished scene and no player', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const rooftop = page.getByRole('region', { name: 'Meet Twig' })
  await expect(rooftop.getByRole('img', { name: /Twig and a friend/ })).toBeVisible()
  await expect(rooftop.getByRole('button')).toHaveCount(2)
  expect(await rooftop.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  const souvenirs = await rooftop.evaluate((el) =>
    ['#twig-farecard > path', '#twig-token', '#twig-coney'].map((selector) => {
      const { width, height } = el.querySelector(selector)!.getBoundingClientRect()
      return height / width
    }),
  )
  // Even on a phone the foreshortened objects should read as lying on the ground.
  expect(souvenirs[0]).toBeLessThan(0.4)
  expect(souvenirs[1]).toBeLessThan(0.55)
  expect(souvenirs[2]).toBeLessThan(0.3)
})

test('the header motion switch remembers off and never replays the greeting', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const toggle = page.getByRole('banner').getByRole('switch', { name: 'Rooftop motion' })
  const rooftop = page.getByRole('region', { name: 'Meet Twig' })
  const moving = () => rooftop.evaluate((el) => el.getAnimations({ subtree: true }).length)
  await expect(toggle).toBeChecked()
  await expect.poll(moving).toBeGreaterThan(0)
  await toggle.click()
  await expect(toggle).not.toBeChecked()
  await expect.poll(moving).toBe(0)
  await page.reload()
  await expect(toggle).not.toBeChecked()
  expect(await moving()).toBe(0)
  await toggle.press('Space')
  await expect(toggle).toBeChecked()
  await expect.poll(moving).toBeGreaterThan(0)
  const arrival = rooftop.locator('.arrival')
  expect(await arrival.evaluate((el) => el.getAnimations().length)).toBe(0)
  await page.getByRole('link', { name: 'Saved', exact: true }).click()
  await expect(toggle).not.toBeAttached()
  await page.getByRole('link', { name: 'Explore', exact: true }).click()
  await expect(toggle).toBeChecked()
  await expect.poll(moving).toBeGreaterThan(0)
  expect(await arrival.evaluate((el) => el.getAnimations().length)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(toggle).toBeDisabled()
  await expect(toggle).not.toBeChecked()
  await expect.poll(moving).toBe(0)
})

test('the intro pauses for Capture and the phone feed without starting over', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const scene = page.getByRole('img', { name: /Twig and a friend/ })
  const track = await scene.evaluateHandle((svg) => svg.getAnimations({ subtree: true })[0])
  const time = () => track.evaluate((a) => Number(a.currentTime))
  const state = () => track.evaluate((a) => a.playState)
  await expect.poll(time).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Capture', exact: true }).click()
  await expect.poll(state).toBe('paused')
  await page.keyboard.press('Escape')
  await expect.poll(state).toBe('running')
  await page.getByRole('button', { name: 'Explore nearby' }).click()
  await expect.poll(state).toBe('paused')
  const pausedAt = await time()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect.poll(time).toBeGreaterThan(pausedAt)
})

test('the arriving pigeon calls out from its beak and Twig answers', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const scene = page.getByRole('img', { name: /Twig and a friend/ })
  const calls = await scene.evaluate((svg) => {
    const tracks = svg.getAnimations({ subtree: true })
    const sample = (time: number) => {
      for (const track of tracks) {
        track.pause()
        track.currentTime = time
      }
      const marks = Array.from(svg.querySelectorAll('.coo')).find(
        (el) => Number(getComputedStyle(el).opacity) > 0,
      )
      if (!marks) return null
      const box = marks.getBoundingClientRect()
      const guest = svg.querySelector('.arrival .beak path')!.getBoundingClientRect()
      const twig = svg.querySelector('.scoot .beak path')!.getBoundingClientRect()
      return { fromGuest: guest.left - box.right, fromTwig: box.left - twig.right }
    }
    return [sample(2850), sample(3150), sample(3750), sample(4050), sample(4999)]
  })
  const [hello, outgoing, answer, reply, end] = calls
  expect(hello?.fromGuest).toBeGreaterThan(0)
  expect(outgoing?.fromGuest).toBeGreaterThan(hello!.fromGuest)
  expect(answer?.fromTwig).toBeGreaterThan(0)
  expect(reply?.fromTwig).toBeGreaterThan(answer!.fromTwig)
  expect(end).toBeNull()
})
