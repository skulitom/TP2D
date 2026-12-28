import { test, expect, type Page } from '@playwright/test'

const byName = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const words = (page: Page) => page.locator('.target').evaluateAll(els => els.map(el => el.textContent!))

async function openGame(page: Page) {
  await page.goto('./')
  await expect(byName(page, 'START GAME')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function controlledTime(page: Page) {
  // Keep the app's own clock, input handlers and animation loop in use, with
  // one browser frame per step for reproducible losses on slower CI machines.
  const time = new Date('2026-12-01T12:00:00Z')
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(time.valueOf() + 1000))
  await openGame(page)
}

async function loseTurn(page: Page) {
  for (let i = 0; i < 120; i++) {
    await page.clock.fastForward(240)
    if (i % 10 === 0 && await page.locator('dialog').isVisible()) return
  }
  await expect(page.locator('dialog')).toBeVisible()
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(e => e.message)).toEqual([])
})

test('loads the shipped game, fonts, art and audio from the Pages subpath', async ({ page }) => {
  const bad: string[] = []
  const assets = new Set<string>()
  page.on('response', response => {
    const url = response.url()
    if (!url.startsWith('http')) return
    if (response.status() >= 400 || !url.startsWith('http://127.0.0.1:4173/TP2D/')) bad.push(url)
    assets.add(url)
  })
  page.on('websocket', socket => bad.push(socket.url()))
  await openGame(page)
  await expect(page).toHaveTitle(/Typer Space/)
  await expect(page.locator('#title')).toBeVisible()
  await expect(page.locator('#best')).toHaveText('000000')
  await byName(page, 'HOW TO PLAY').click()
  await expect(page.locator('dialog')).toContainText('Motherships')
  await byName(page, 'GOT IT').click()
  await byName(page, 'START GAME').click()
  await expect(page.locator('.target')).toHaveCount(4)
  await expect.poll(() => [...assets].filter(url => url.endsWith('.mp3')).length).toBe(2)
  expect([...assets].filter(url => url.endsWith('.woff2'))).toHaveLength(2)
  expect([...assets].some(url => url.includes('/assets/orbit-'))).toBe(true)
  expect(bad).toEqual([])
})

test('keyboard lock, backspace, a hit and pause through nested menus', async ({ page }) => {
  await openGame(page)
  await page.keyboard.press('Enter')
  const word = (await words(page))[0]
  await page.keyboard.press(word[0].toLowerCase())
  await expect(page.locator('.locked span').first()).toHaveText(word[0])
  await page.keyboard.press('Backspace')
  await expect(page.locator('.locked')).toHaveCount(0)
  await page.keyboard.type(word.toLowerCase())
  await expect(page.locator('.target[data-word="' + word + '"]')).toHaveCount(0)
  await expect(page.locator('#score')).not.toHaveText('000000')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveAttribute('data-panel', 'pause')
  const position = await page.locator('.target').first().boundingBox()
  await byName(page, 'SETTINGS').click()
  await expect(page.locator('.current-level')).toHaveText('Normal')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveAttribute('data-panel', 'pause')
  expect(await page.locator('.target').first().boundingBox()).toEqual(position)
  await byName(page, 'RESUME').click()
  await expect(page.locator('dialog')).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await byName(page, 'RESTART').click()
  await expect(page.locator('#score')).toHaveText('000000')
  await byName(page, 'Pause game').click()
  await byName(page, 'MAIN MENU').click()
  await expect(byName(page, 'START GAME')).toBeVisible()
})

test('audio, motion, difficulty and keyboard settings persist', async ({ page }) => {
  await openGame(page)
  await byName(page, 'Mute sound').click()
  await byName(page, 'Settings').click()
  await byName(page, 'Hard').click()
  await byName(page, 'Show').click()
  await page.getByRole('switch', { name: 'Reduce motion' }).click()
  await byName(page, 'DONE').click()
  await page.reload()
  await expect(byName(page, 'Unmute sound')).toBeVisible()
  await expect(page.locator('#difficulty')).toHaveText('Hard')
  await expect(page.locator('html')).toHaveClass('reduced')
  await byName(page, 'START GAME').click()
  await expect(page.locator('#keyboard')).toBeVisible()
  await byName(page, 'Unmute sound').click()
  await expect(byName(page, 'Mute sound')).toBeVisible()
})

test('a solo loss, saved score, replay and shareable challenge all work', async ({ page, context }) => {
  await controlledTime(page)
  await byName(page, 'START GAME').click()
  const formation = await words(page)
  await page.keyboard.type(formation[0])
  await page.clock.fastForward(60)
  const score = await page.locator('#score').innerText()
  expect(Number(score)).toBeGreaterThan(0)
  await loseTurn(page)
  await expect(page.locator('dialog .final-score')).toHaveText(score)
  await byName(page, 'CHALLENGE A FRIEND').click()
  const link = await page.locator('#challenge-url').inputValue()
  expect(link).toContain('/TP2D/#challenge=1-normal-')
  await byName(page, 'BACK').click()
  await byName(page, 'PLAY AGAIN').click()
  await expect(page.locator('#score')).toHaveText('000000')
  await page.keyboard.press('Escape')
  await byName(page, 'MAIN MENU').click()
  await page.reload()
  await expect(page.locator('#best')).toHaveText(score)
  await byName(page, 'View high scores').click()
  await expect(page.locator('tbody')).toContainText(score)
  await byName(page, 'Easy').click()
  await expect(page.locator('tbody')).toContainText('No scores yet')
  const challenge = await context.newPage()
  await challenge.goto(link)
  await expect(challenge.locator('.final-score')).toHaveText(score)
  await byName(challenge, 'ACCEPT').click()
  expect(await words(challenge)).toEqual(formation)
  await expect(challenge.locator('#pilot')).toHaveText('GOAL ' + score)
  await challenge.keyboard.press('Escape')
  await byName(challenge, 'MAIN MENU').click()
  expect(new URL(challenge.url()).hash).toBe('')
  expect(await challenge.pageErrors()).toEqual([])
  await challenge.close()
})

test('local players get the same start, a ranking, and separate solo scores', async ({ page }) => {
  await controlledTime(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#players')).toHaveText('2 PLAYERS')
  await byName(page, 'START GAME').click()
  await expect(page.locator('#dialog-title')).toHaveText('PLAYER 1')
  await byName(page, 'START TURN').click()
  const formation = await words(page)
  await page.keyboard.type(formation[0])
  await loseTurn(page)
  await byName(page, 'NEXT PLAYER').click()
  await expect(page.locator('#dialog-title')).toHaveText('PLAYER 2')
  await byName(page, 'START TURN').click()
  expect(await words(page)).toEqual(formation)
  await loseTurn(page)
  await expect(page.locator('#dialog-title')).toHaveText('P1 WINS!')
  await byName(page, 'MAIN MENU').click()
  await expect(page.locator('#best')).toHaveText('000000')
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('one tap registers one character and the number row fires a bomb', async ({ page }) => {
    await controlledTime(page)
    await byName(page, 'START GAME').tap()
    const keyboard = page.locator('#keyboard')
    await expect(keyboard).toBeVisible()
    const formation = await words(page)
    const tap = async (key: string) => {
      await keyboard.locator('[data-key="' + key + '"]').tap()
      await page.clock.fastForward(45)
    }
    await tap(formation[0][0])
    await expect(page.locator('.locked span').first()).toHaveText(formation[0][0])
    await expect(keyboard.locator('.expected')).toHaveText(formation[0][1])
    await tap('Backspace')
    await expect(keyboard.locator('.expected')).toHaveCount(0)
    for (const key of formation[0]) await tap(key)
    await expect(page.locator('#accuracy')).toHaveText('100%')
    await expect(page.locator('.locked')).toHaveCount(0)
    for (let i = 0; i < 10; i++) await page.clock.fastForward(220)
    await expect(page.locator('.bomb')).toBeVisible()
    await tap(await page.locator('.bomb').innerText())
    await expect(page.locator('.bomb')).toHaveCount(0)
    await expect(page.locator('#accuracy')).toHaveText('100%')
    await page.setViewportSize({ width: 844, height: 390 })
    await page.clock.fastForward(60)
    await expect(page.locator('#field')).toBeInViewport()
    await expect(keyboard).toBeInViewport({ ratio: 1 })
  })
})

test('a challenge pasted into the current tab uses its difficulty for this run only', async ({ page }) => {
  await openGame(page)
  await byName(page, 'More players').click()
  await page.evaluate(() => { location.hash = 'challenge=1-hard-3274821-50' })
  await byName(page, 'ACCEPT').click()
  await expect(page.locator('#pilot')).toHaveText('GOAL 000050')
  await page.keyboard.type((await words(page))[0])
  await expect(page.locator('#pilot')).toHaveText('BEATEN!')
  await page.keyboard.press('Escape')
  await byName(page, 'SETTINGS').click()
  await expect(page.locator('.current-level')).toHaveText('Hard')
  await byName(page, 'DONE').click()
  await byName(page, 'MAIN MENU').click()
  await expect(page.locator('#players')).toHaveText('1 PLAYER')
  await expect(page.locator('#difficulty')).toBeHidden()
})

test('the field and keyboard fit together when resizing a live game', async ({ page }) => {
  await controlledTime(page)
  await byName(page, 'Settings').click()
  await byName(page, 'Show').click()
  await byName(page, 'DONE').click()
  await byName(page, 'START GAME').click()
  for (const [width, height] of [[320, 568], [390, 844], [740, 360], [768, 1024], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await page.clock.fastForward(60)
    await expect(page.locator('#keyboard')).toBeInViewport({ ratio: 1 })
    const visible = await page.locator('#field').evaluate(field => {
      const area = field.getBoundingClientRect()
      const labels = Array.from(field.querySelectorAll('.target'), target => target.getBoundingClientRect())
      return labels.every((label, i) =>
        label.x >= area.x && label.right <= area.right && label.y >= area.y && label.bottom <= area.bottom
        && labels.slice(i + 1).every(other => other.x >= label.right || other.right <= label.x
          || other.y >= label.bottom || other.bottom <= label.y))
    })
    expect(visible, width + '×' + height).toBe(true)
  }
})
