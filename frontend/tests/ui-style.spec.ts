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
    assets: 'fixed',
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

test('system snapshots keep their own sources, missing values, failures and installation state in both styles', async ({
  page,
  request,
}, info) => {
  const engine = await (await request.get('/api/engine')).json()
  const local = await (await request.get('/api/local-environment')).json()
  const memory = { total: 16e9, used: 6e9, free: 10e9 }
  const hostTime = '2026-12-12T00:02:00Z',
    checked = '2026-12-12T00:03:00Z',
    disk = '2026-12-12T00:04:00Z',
    scan = '2026-12-12T00:05:00Z'
  let failed = false,
    checks = 0
  await page.route('**/api/system', (r) =>
    failed
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({
          json: {
            host: 'QA-host',
            runtime_kind: 'native',
            updated_at: hostTime,
            os: 'Windows-11-qa',
            python: '3.12',
            gpu_error: null,
            gpus: [{ ...memory, index: '0', name: 'QA GPU', driver: 'qa' }],
            ram: { total: 32e9, used: 8e9, free: 24e9 },
            disk: { ...memory, path: 'C:/test' },
          },
        }),
  )
  await page.route('**/api/engine', (r) =>
    r.fulfill({
      json: {
        ...engine,
        connected: !failed,
        diagnostics: {
          ...engine.diagnostics,
          status: failed ? 'offline' : 'available',
          checked_at: checked,
          system: { ...engine.diagnostics.system, pytorch: '2.8-qa', comfyui: '0.9-qa' },
        },
      },
    }),
  )
  await page.route('**/api/storage', (r) =>
    r.fulfill({
      json: {
        checked_at: disk,
        totals: { total: 1000e9, free: 400e9, volume_count: 1, partial: false },
        directories: [],
        warnings: [],
        volumes: [],
      },
    }),
  )
  await page.route('**/api/storage/categories', (r) =>
    r.fulfill({
      json: {
        scope: { version: 'one', roots: [], external_engine: false, unavailable: [] },
        scan: null,
        known: {
          models: { bytes: 50e9, checked_at: scan, stale_reason: 'scope changed' },
          artworks: { bytes: 12e9, checked_at: scan, stale_reason: null },
        },
      },
    }),
  )
  await page.route('**/api/local-environment', (r) => {
    if (r.request().method() === 'POST' && ++checks > 1)
      return r.fulfill({ status: 503, json: { detail: 'QA local failure' } })
    return r.fulfill({
      json: {
        ...local,
        status: checks ? 'available' : 'not_checked',
        checked_at: checks ? checked : null,
      },
    })
  })
  await page.goto('/#/system')
  const cards = page.locator('.system-card')
  const tab = (name: string) => page.getByRole('tab', { name, exact: true })
  const overview = page.locator('#system-panel-overview')
  for (const style of ['essential', 'advanced'] as const) {
    await styleButton(page, style).click()
    await expect(cards).toHaveCount(3)
    for (const value of ['QA GPU', '6 GB / 16 GB', '8 GB / 32 GB'])
      await expect(cards.nth(0)).toContainText(value)
    for (const value of ['0.9-qa', '2.8-qa', engine.url])
      await expect(cards.nth(1)).toContainText(value)
    for (const value of ['600 GB', '60%', '50 GB · 已過期', '12 GB', '未知'])
      await expect(cards.nth(2)).toContainText(value)
    await expect(overview).toContainText('分類容量已過期')
    await expect(overview).toContainText('安裝尚未檢查')
    await expect(page.locator('.system-verdict')).toContainText('1 項需要處理')
    if (style === 'essential') await page.locator('.system-sources summary').click()
    for (const time of [hostTime, checked, disk, scan])
      await expect(
        page.locator('.system-sources time[datetime="' + time + '"]').first(),
      ).toBeVisible()
    await tab('主機與引擎').click()
    await expect(page.locator('.host-panel')).toContainText('QA-host')
    await tab('儲存與目錄').click()
    await expect(page.getByRole('region', { name: '目錄與磁碟容量' })).toBeVisible()
    await tab('總覽').click()
    await overview.getByRole('button', { name: '檢查安裝', exact: true }).click()
    await expect(page.locator('#system-panel-installation')).toBeFocused()
    await tab('總覽').click()
  }
  expect(checks).toBe(0)
  await tab('安裝與部署').click()
  const check = page.getByRole('button', { name: '檢查本機 ComfyUI 安裝' })
  await check.click()
  await expect(page.locator('.local-environment .chip')).toHaveText('檢查完成')
  await check.click()
  await expect(page.locator('.local-environment .chip')).toHaveText('更新失敗')
  await tab('總覽').click()
  await expect(overview).toContainText('本機檢查快照已過期')
  failed = true
  const refresh = page.getByRole('button', { name: '重新整理', exact: true })
  await refresh.click()
  await expect(cards.first()).toContainText('資料過期')
  await expect(cards.nth(1)).toContainText('離線')
  await expect(cards.nth(1)).not.toContainText('2.8-qa')
  await page.route('**/api/engine', (r) => r.fulfill({ status: 503, json: {} }))
  await refresh.click()
  await expect(cards.nth(1).locator('.chip')).toHaveText('未知')
  await expect(overview).toContainText('引擎未知')
  await tab('主機與引擎').click()
  await expect(page.locator('.engine-heading .status')).toHaveText('未知')
  await tab('總覽').click()
  await page.setViewportSize({ width: 390, height: 900 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
  await page.screenshot({ path: info.outputPath('stale-system.png'), fullPage: true })
  expect(checks).toBe(2)
})
test('common settings keep draft paths and addresses independent of the applied engine', async ({
  page,
  request,
}) => {
  const saved = await (await request.get('/api/settings')).json()
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && /\/api\/(settings|engine\/test|local-model-paths)$/.test(r.url()))
      writes.push(r.method())
  })
  await page.route('**/api/engine/test', (r) => r.fulfill({ json: { connected: true } }))
  await page.goto('/#/settings')
  const address = page.locator('#url'),
    paths = page.locator('#local-checkpoint-paths')
  const draft = 'http://draft.invalid:8177'
  const tab = (name: string) => page.getByRole('tab', { name, exact: true })
  await expect(address).toHaveValue(saved.comfy_url)
  await address.fill(draft)
  await expect(page.locator('.active-address')).toContainText('位址尚未保存')
  await page.getByRole('button', { name: /作品排版 ·/ }).click()
  await expect(page.locator('#appearance-layout')).toBeFocused()
  await tab('引擎連線').click()
  await page.getByRole('button', { name: '管理模型路徑', exact: true }).click()
  await expect(tab('模型路徑')).toBeFocused()
  await paths.fill('C:/draft/qa')
  for (const style of ['advanced', 'essential'] as const) {
    await styleButton(page, style).click()
    await expect(paths).toHaveValue('C:/draft/qa')
    await expect(page.locator('.directory-details')).toHaveJSProperty('open', style === 'advanced')
    for (const name of ['外觀與語言', '資料與隱私', '診斷', '引擎連線']) await tab(name).click()
    await expect(address).toHaveValue(draft)
    await page.getByRole('button', { name: '測試（不保存）' }).click()
    await expect(page.locator('.settings [role=status]')).toContainText('尚未保存')
    await expect(page.locator('.active-address code')).toHaveText(saved.comfy_url)
    await tab('模型路徑').click()
    await expect(paths).toHaveValue('C:/draft/qa')
  }
  expect(writes).toEqual(['POST', 'POST'])
  expect(await (await request.get('/api/settings')).json()).toEqual(saved)
})
