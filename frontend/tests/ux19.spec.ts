import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 1440, height: 900 } })
const layout = (page: Page, library: string, name: string) =>
  page.getByRole('group', { name: library + '排版' }).getByRole('button', { name })
const inBounds = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

test('each gallery layout supports keyboard restore with confirmation and no dispatch', async ({
  page,
  request,
}, info) => {
  const { artwork_id, prompts } = await (await request.get('/qa/state')).json()
  const item = await (await request.get('/api/artworks/' + artwork_id)).json()
  await page.goto('/#/gallery')
  await page.getByLabel('搜尋作品', { exact: true }).fill(item.title)
  const card = page
    .locator('.artwork-card')
    .filter({ has: page.locator('a[href*="' + artwork_id + '"]') })
  const action = card.locator('.quick-restore')
  const dialog = page.getByRole('dialog', { name: '載入創作設定' })
  for (const name of ['瀑布流', '清單', '固定']) {
    await layout(page, '作品', name).click()
    await expect(card.locator('.quick-download')).toHaveAttribute(
      'href',
      '/api/artworks/' + artwork_id + '/image?download=true',
    )
    await expect(action).toBeEnabled()
    await action.focus()
    await expect(action).toHaveCSS('opacity', '1')
    await action.press('Enter')
    await expect(dialog).toContainText(item.checkpoint)
    await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
    await expect(dialog).toContainText('不會自動生成')
    await page.keyboard.press('Escape')
    await expect(action).toBeFocused()
    if (name === '清單') await page.screenshot({ path: info.outputPath('gallery-list.png') })
  }
  await action.click()
  await dialog.getByRole('button', { name: '確認載入' }).click()
  await expect(page).toHaveURL(/#\/studio\/checkpoint/)
  await expect(page.locator('#draft-prompt')).toHaveValue(item.parameters.prompt)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(prompts)
})

test('asset layout persists separately and switching appearance preserves unsaved metadata', async ({
  page,
  request,
}, info) => {
  const { asset_id } = await (await request.get('/qa/state')).json()
  await page.goto('/#/gallery')
  await layout(page, '作品', '瀑布流').click()
  await page.goto('/#/assets')
  await expect(layout(page, '素材', '固定')).toHaveAttribute('aria-pressed', 'true')
  await layout(page, '素材', '瀑布流').click()
  const cover = page.locator('[data-asset-cover="' + asset_id + '"]')
  await expect(page.locator('.asset-grid.masonry .asset-card').first()).toHaveCSS(
    'grid-row-end',
    /span/,
  )
  await layout(page, '素材', '清單').click()
  await page.reload()
  await expect(layout(page, '素材', '清單')).toHaveAttribute('aria-pressed', 'true')
  await expect(cover).toBeVisible()
  await page.screenshot({ path: info.outputPath('asset-list.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await inBounds(page)
  await cover.click()
  const dialog = page.locator('.asset-dialog')
  await dialog.getByRole('button', { name: '編輯素材資料' }).click()
  const title = dialog.getByLabel('素材名稱')
  await title.fill('未保存的素材名稱')
  await dialog.getByRole('button', { name: '完整模式' }).click()
  await dialog.getByRole('button', { name: /切換至[深淺]色/ }).click()
  await expect(title).toHaveValue('未保存的素材名稱')
  await expect(dialog.locator('.asset-shortcuts, .asset-action-create')).toHaveCount(0)
  page.once('dialog', (d) => d.accept())
  await page.keyboard.press('Escape')
  await expect(cover).toBeFocused()
  await page.goto('/#/gallery')
  await expect(layout(page, '作品', '瀑布流')).toHaveAttribute('aria-pressed', 'true')
})

test('a partially saved job opens the requested output even from the gallery', async ({
  page,
  request,
}) => {
  await request.post('/qa/engine/success')
  try {
    const [job] = await (await request.post('/qa/studio-results?registered=true&multi=true')).json()
    expect((await request.post('/api/jobs/' + job.id + '/artworks?index=1')).ok()).toBeTruthy()
    const { items } = await (await request.get('/api/jobs/' + job.id + '/results')).json()
    await page.goto('/#/gallery')
    const trigger = page.getByRole('button', { name: /任務抽屜/ })
    const entry = page.locator('[data-task-id="' + job.id + '"]')
    await trigger.click()
    await expect(entry.getByRole('button', { name: '到作品庫匯入' })).toBeVisible()
    await entry.getByRole('button', { name: /開啟已保存作品 · 第 2 張/ }).click()
    await expect(page.locator('.artwork-dialog .preview-image img')).toHaveAttribute(
      'src',
      '/api/artworks/' + items[1].artwork_id + '/image',
    )
    await page.keyboard.press('Escape')
    await trigger.click()
    await entry.getByRole('button', { name: '到作品庫匯入' }).click()
    await expect(page.locator('#artwork-job')).toHaveValue(job.id)
  } finally {
    await request.post('/qa/studio-results/reset')
    await request.post('/qa/engine/uncertain')
  }
})

test('system summary links move focus to three different sections', async ({ page }) => {
  await page.goto('/#/system')
  for (const [text, id] of [
    ['查看主機詳情', 'system-host'],
    ['查看引擎詳情', 'system-engine'],
    ['查看容量與分類掃描', 'storage-overview'],
  ]) {
    await page.getByRole('button', { name: new RegExp(text) }).click()
    await expect(page.locator('#' + id)).toBeFocused()
    await expect(page.locator('#' + id)).toBeInViewport()
  }
})

test('model picker retains a query across style switches and closes on the equivalent control', async ({
  page,
}) => {
  await page.goto('/#/studio/checkpoint')
  await page.getByRole('button', { name: '圖文選模與預設' }).click()
  const dialog = page.getByRole('dialog', { name: '圖文選模' })
  await dialog.getByLabel('搜尋模型').fill('demo')
  await dialog.getByRole('button', { name: '完整模式' }).click()
  await expect(dialog.getByLabel('搜尋模型')).toHaveValue('demo')
  await page.keyboard.press('Escape')
  await expect(page.locator('#draft-model')).toBeFocused()
})

test('only complete reports allow a healthy verdict and partial category readings keep their last reliable value', async ({
  page,
  request,
}) => {
  const engine = await (await request.get('/api/engine')).json()
  const local = await (await request.get('/api/local-environment')).json()
  const checked_at = '2026-12-13T02:00:00Z'
  const memory = { total: 16e9, used: 4e9, free: 12e9 }
  const scope = { version: 'one', roots: [], external_engine: false, unavailable: [] }
  const known = { bytes: 10e9, checked_at, stale_reason: null }
  let partial = false
  await page.route('**/api/system', (r) =>
    r.fulfill({
      json: {
        host: 'test',
        runtime_kind: 'native',
        updated_at: checked_at,
        os: 'test',
        python: '3.12',
        gpus: [{ ...memory, name: 'Test GPU', index: '0' }],
        ram: memory,
        disk: { ...memory, path: 'C:/test' },
      },
    }),
  )
  await page.route('**/api/engine', (r) =>
    r.fulfill({
      json: {
        ...engine,
        connected: true,
        diagnostics: {
          ...engine.diagnostics,
          status: 'available',
          checked_at,
          system: { ...engine.diagnostics.system, comfyui: '0.9-qa', pytorch: '2.8-qa' },
        },
      },
    }),
  )
  await page.route('**/api/local-environment', (r) =>
    r.fulfill({ json: { ...local, status: 'available', checked_at } }),
  )
  await page.route('**/api/storage', (r) =>
    r.fulfill({
      json: {
        checked_at,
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
        scope,
        known: { models: known, artworks: known },
        scan: partial
          ? {
              scope,
              id: 'partial',
              status: 'partial',
              finished_at: checked_at,
              visited: 1,
              volumes: [],
              issues: [],
              issue_count: 0,
              categories: {
                models: { status: 'partial', bytes: null, observed_bytes: 1e9 },
                artworks: { status: 'complete', bytes: 10e9, observed_bytes: 10e9 },
              },
            }
          : null,
      },
    }),
  )
  await page.goto('/#/system')
  await expect(page.locator('.system-verdict')).toContainText('整體正常')
  partial = true
  await page.reload()
  await expect(page.locator('.system-card').last()).toContainText('10 GB · 上次可靠值')
  await expect(page.locator('.system-verdict')).toContainText('資料待確認')
})

test('a three-way comparison highlights known differences only on the relevant images', async ({
  page,
  request,
}, info) => {
  const { items, group } = await (await request.post('/qa/artwork-set')).json()
  for (const [i, cfg] of [5, null, 7].entries()) {
    await page.route('**/api/artworks/' + items[i].id, async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      json.parameters.cfg = cfg
      json.parameters.steps = i === 2 ? null : 12
      await route.fulfill({ response, json })
    })
  }
  await page.goto('/#/gallery')
  await page.getByLabel('搜尋作品', { exact: true }).fill(group)
  await expect(page.locator('.artwork-card')).toHaveCount(5)
  for (const item of items.slice(0, 3)) {
    await page.getByRole('button', { name: '選取作品：' + item.title, exact: true }).click()
  }
  await page.getByRole('button', { name: '並排比較（2–4 張）', exact: true }).click()
  const comparison = page.getByRole('region', { name: '作品並排比較', exact: true })
  await expect(comparison.locator('.difference-summary')).toContainText('CFG')
  await expect(comparison.locator('.difference-summary')).not.toContainText('Steps')
  const summary = comparison.locator('article .image-differences')
  await expect(summary.nth(0)).toContainText('CFG · 5')
  await expect(summary.nth(1)).not.toContainText('CFG')
  await expect(summary.nth(2)).toContainText('CFG · 7')
  await expect(comparison.getByRole('row', { name: /CFG/ })).toContainText('未知／未設定')
  await page.screenshot({ path: info.outputPath('comparison.png') })
})

test('UX23 keyboard shortcuts for asset editing and other architectures do not dispatch jobs', async ({
  page,
  request,
}) => {
  const { prompts, asset_id } = await (await request.get('/qa/state')).json()
  await page.goto('/#/assets')
  const card = page
    .locator('.asset-card')
    .filter({ has: page.locator('[data-asset-cover="' + asset_id + '"]') })
  const edit = card.getByRole('button', { name: /^編輯素材 / })
  await expect(edit).toBeEnabled()
  await edit.press('Enter')
  await expect(card.getByLabel('素材名稱')).toBeFocused()
  await card.getByLabel('素材名稱').fill('取消這次修改')
  await card.getByRole('button', { name: '取消' }).click()
  await expect(edit).toBeFocused()
  await expect(card.locator('h2')).not.toHaveText('取消這次修改')
  await edit.press('Enter')
  const original = await card.getByLabel('素材名稱').inputValue()
  await card.getByLabel('素材名稱').fill('儲存測試名稱')
  await card.getByRole('button', { name: '保存素材資料' }).click()
  await expect(edit).toBeFocused()
  await expect(card.locator('h2')).toHaveText('儲存測試名稱')
  await edit.click()
  await card.getByLabel('素材名稱').fill(original)
  await card.getByRole('button', { name: '保存素材資料' }).click()
  await expect(edit).toBeFocused()
  await expect(card.locator('h2')).toHaveText(original)
  for (const [name, route] of [
    ['FLUX', 'flux'],
    ['Krea 2', 'krea2'],
  ]) {
    await page.goto('/#/models')
    const shortcut = page
      .getByRole('region', { name: '其他生成架構' })
      .getByRole('button', { name: '前往 ' + name + ' 創作' })
    await expect(shortcut).toBeEnabled()
    await shortcut.press('Enter')
    await expect(page).toHaveURL(new RegExp('#/studio/' + route + '$'))
    await expect(page.locator('#' + (route === 'flux' ? 'flux' : 'krea') + '-prompt')).toBeVisible()
  }
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(prompts)
})
