import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const displayKey = 'atelier-display-preferences-v2'
const creationKey = 'atelier-creation-mode-v1'
const labels = { essential: '簡潔模式', advanced: '完整模式' }
type Style = keyof typeof labels

function styleButton(page: Page, style: Style) {
  return page.locator('.app-topbar').getByRole('button', { name: labels[style] })
}

async function expectStyle(page: Page, style: Style) {
  await expect(page.locator('html')).toHaveAttribute('data-ui', style)
  await expect(styleButton(page, style)).toHaveAttribute('aria-pressed', 'true')
  await expect(styleButton(page, style === 'essential' ? 'advanced' : 'essential')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
}

test('both style switches stay in sync without leaving settings or replacing its form', async ({
  page,
}, info) => {
  await page.goto('/#/settings')
  const address = page.getByLabel('引擎位址', { exact: true })
  await expect(address).toHaveValue(/http/)
  await address.fill('http://draft.invalid:8188')
  await page.getByRole('tab', { name: '外觀與語言' }).click()
  const panel = page.getByRole('tabpanel', { name: '外觀與語言' })
  const buttons = panel.getByRole('group', { name: '介面風格' })
  const before = await page.evaluate(() => [location.href, history.length, performance.timeOrigin])
  await expectStyle(page, 'essential')
  await expect(page.locator('.page-mark')).toBeHidden()
  await buttons.getByRole('button', { name: '完整模式' }).press('Enter')
  await expectStyle(page, 'advanced')
  await expect(page.locator('.page-mark')).toBeVisible()
  await styleButton(page, 'essential').press('Space')
  await expect(styleButton(page, 'essential')).toBeFocused()
  await expect(buttons.getByRole('button', { name: '簡潔模式' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(buttons.getByRole('button', { name: '完整模式' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  expect(
    await page.evaluate(() => [location.href, history.length, performance.timeOrigin]),
  ).toEqual(before)
  for (const width of [1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(buttons).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath('appearance-' + width + '.png') })
  }
  await page.getByRole('tab', { name: '引擎連線' }).click()
  await expect(address).toHaveValue('http://draft.invalid:8188')
})

test('appearance controls stay readable immediately after switching themes in both styles', async ({
  page,
}) => {
  await page.goto('/#/settings')
  await page.getByRole('tab', { name: '外觀與語言' }).click()
  for (const style of ['essential', 'advanced'] as const) {
    await styleButton(page, style).click()
    for (const theme of ['light', 'dark']) {
      await page.locator('#appearance-theme').selectOption(theme)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      expect(result.violations, style + ' / ' + theme).toEqual([])
    }
  }
})

test('the same style follows navigation across all eight workspaces', async ({ page }) => {
  await page.goto('/#/system')
  const nav = page.getByRole('navigation', { name: '主要導覽' })
  const original = await page.evaluate(() => performance.timeOrigin)
  let style: Style = 'essential'
  for (const name of [
    '創作工作台',
    '作品庫',
    '實驗比較',
    '參考素材',
    '模型庫',
    '訓練工作區',
    '系統資訊',
    '設定',
  ]) {
    const item = nav.getByRole('button', { name, exact: true })
    await item.click()
    await expectStyle(page, style)
    const url = page.url()
    style = style === 'essential' ? 'advanced' : 'essential'
    await styleButton(page, style).click()
    await expectStyle(page, style)
    await expect(item).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveURL(url)
  }
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(original)
})

for (const style of ['essential', 'advanced'] as const)
  for (const flow of ['simple', 'checkpoint'])
    for (const theme of ['dark', 'light'])
      test(`restore ${style} / ${flow} / ${theme} independently`, async ({
        page,
        browser,
        request,
      }) => {
        const before = (await (await request.get('/qa/state')).json()).prompts
        await page.goto('/#/system')
        const start = page.url()
        await page.getByRole('navigation').getByRole('button', { name: '創作工作台' }).click()
        await expectStyle(page, 'essential')
        await expect(page).toHaveURL(/#\/studio\/simple$/)
        if (theme === 'light') await page.getByRole('button', { name: '切換至淺色' }).click()
        const tab = flow === 'simple' ? '簡易創作' : '進階工作台'
        await page.getByRole('tab', { name: tab }).click()
        const recipe = page.getByRole('button', { name: '清晨咖啡館', exact: true })
        if (flow === 'simple') await recipe.click()
        else await page.locator('#draft-prompt').fill('unsaved landscape')
        const studio = page.url()
        await styleButton(page, 'advanced').click()
        if (style === 'essential') await styleButton(page, style).click()
        await expectStyle(page, style)
        await expect(page).toHaveURL(studio)
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        if (flow === 'simple') await expect(recipe).toHaveAttribute('aria-pressed', 'true')
        else await expect(page.locator('#draft-prompt')).toHaveValue('unsaved landscape')

        // Start outside the studio so the old URL cannot supply the preferred workflow.
        const reopened = await browser.newPage({
          storageState: await page.context().storageState(),
        })
        try {
          await reopened.goto(start)
          await expectStyle(reopened, style)
          await expect(reopened.locator('html')).toHaveAttribute('data-theme', theme)
          await reopened.getByRole('navigation').getByRole('button', { name: '創作工作台' }).click()
          await expect(reopened).toHaveURL(studio)
          await expect(reopened.getByRole('tab', { name: tab })).toHaveAttribute(
            'aria-selected',
            'true',
          )
          await expectStyle(reopened, style)
        } finally {
          await reopened.close()
        }
        expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
      })

test('first direct workflow and an existing browser with only a creation preference are distinct', async ({
  page,
}) => {
  await page.goto('/#/studio/checkpoint')
  await expectStyle(page, 'essential')
  await page.reload()
  await expectStyle(page, 'essential')
  await page.evaluate(
    ({ displayKey, creationKey }) => {
      localStorage.removeItem(displayKey)
      localStorage.setItem(creationKey, 'simple')
    },
    { displayKey, creationKey },
  )
  await page.reload()
  await expectStyle(page, 'advanced')
  await expect(page.locator('#draft-prompt')).toBeVisible()
  await styleButton(page, 'essential').click()
  await page.goto('/#/studio/flux')
  await expect(page.locator('#flux-prompt')).toBeVisible()
  await expectStyle(page, 'essential')
})

test('corrupt data is reported without a write on load and a bad style keeps valid fields', async ({
  page,
}) => {
  await page.goto('/#/settings')
  await page.evaluate((key) => localStorage.setItem(key, '{'), displayKey)
  await page.reload()
  await expectStyle(page, 'essential')
  await expect(page.getByText(/無法讀取顯示偏好/)).toBeVisible()
  expect(await page.evaluate((key) => localStorage.getItem(key), displayKey)).toBe('{')
  const saved = {
    version: 2,
    uiStyle: 'unknown',
    theme: 'light',
    advanced: true,
    references: true,
    models: 'cards',
    artworks: 'masonry',
  }
  await page.evaluate(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), {
    key: displayKey,
    saved,
  })
  await page.reload()
  await expectStyle(page, 'essential')
  await expect(page.getByText(/無法辨識介面風格/)).toBeVisible()
  await styleButton(page, 'advanced').click()
  await expect(page.locator('.preference-error')).toHaveCount(0)
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), displayKey)).toEqual({
    ...saved,
    uiStyle: 'advanced',
  })
})

for (const blocked of ['read and write', 'read only', 'write only'])
  test(`blocked storage (${blocked}) keeps preferences usable in memory`, async ({ page }) => {
    await page.addInitScript((blocked) => {
      const deny = () => {
        throw new DOMException('Blocked by browser', 'SecurityError')
      }
      if (blocked === 'read and write') Object.defineProperty(window, 'localStorage', { get: deny })
      else if (blocked === 'read only') Storage.prototype.getItem = deny
      else Storage.prototype.setItem = deny
    }, blocked)
    await page.goto('/#/settings')
    if (blocked !== 'write only') await expect(page.getByText(/無法讀取顯示偏好/)).toBeVisible()
    await styleButton(page, 'advanced').click()
    await expect(page.getByText(/無法保存顯示偏好/)).toBeInViewport()
    await page.getByRole('button', { name: '切換至淺色' }).click()
    const nav = page.getByRole('navigation')
    await nav.getByRole('button', { name: '創作工作台' }).click()
    await page.getByRole('tab', { name: '進階工作台' }).click()
    await expect(page.locator('#draft-prompt')).toBeVisible()
    await expect(page.getByText(/無法保存顯示偏好/)).toBeInViewport()
    await nav.getByRole('button', { name: '設定' }).click()
    await expectStyle(page, 'advanced')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('tab', { name: '外觀與語言' }).click()
    await page.getByRole('button', { name: '重設顯示偏好' }).click()
    await expectStyle(page, 'essential')
    await expect(page.getByText(/已恢復預設排版/)).toHaveCount(0)
    await nav.getByRole('button', { name: '創作工作台' }).click()
    await expect(page).toHaveURL(/#\/studio\/checkpoint$/)
    if (blocked === 'read only') expect(await page.evaluate(() => localStorage.length)).toBe(0)
  })
