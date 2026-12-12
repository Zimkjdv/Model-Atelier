import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'

test('asset names keep card rows aligned and action icons visually centered', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  const source = await (await request.get('/api/assets/' + state.asset_id)).json()
  const image = await (await request.get('/api/assets/' + state.asset_id + '/image')).body()
  const names = [
    '[UI驗證] 山巒參考圖',
    '469589683_1531471580858677_6134171745250946552_n.jpg',
    '這是一個很長的中文素材名稱'.repeat(6).slice(0, 100),
  ]
  const assets = names.map((title, i) => ({
    ...source,
    id: randomUUID(),
    title,
    purpose: ['style', 'character', 'composition'][i],
  }))
  await page.route('**/api/library/assets?**', (route) =>
    route.fulfill({
      json: { items: assets, total: assets.length, next_cursor: null, previous_cursor: null },
    }),
  )
  await page.route('**/api/assets/*/image', (route) =>
    route.fulfill({ body: image, contentType: 'image/png' }),
  )
  let writes = 0
  page.on('request', (r) => {
    if (r.url().includes('/api/') && r.method() !== 'GET') writes++
  })
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/assets')
    const cards = page.locator('.asset-card')
    await expect(cards).toHaveCount(3)
    await expect
      .poll(() =>
        cards
          .locator('img')
          .evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete)),
      )
      .toBe(true)
    for (const selector of [
      '.asset-card-heading h2',
      ':scope > p',
      ':scope > .asset-actions',
      '.asset-management > summary',
    ]) {
      const boxes = await Promise.all(
        [0, 1, 2].map((index) => cards.nth(index).locator(selector).boundingBox()),
      )
      expect(
        Math.max(...boxes.map((box) => box!.y)) - Math.min(...boxes.map((box) => box!.y)),
        selector,
      ).toBeLessThanOrEqual(1)
    }
    const heights = await cards.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().height),
    )
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
    for (let i = 0; i < names.length; i++) {
      const title = cards.nth(i).locator('h2')
      await expect(title).toHaveText(names[i])
      await expect(title).not.toHaveAttribute('title')
      const layout = await title.evaluate((element) => {
        const style = getComputedStyle(element)
        return {
          height: element.getBoundingClientRect().height,
          lineHeight: parseFloat(style.lineHeight),
          whiteSpace: style.whiteSpace,
          overflow: style.textOverflow,
          clipped: element.scrollWidth > element.clientWidth,
        }
      })
      expect(layout.height).toBeLessThanOrEqual(layout.lineHeight + 1)
      expect(layout.whiteSpace).toBe('nowrap')
      expect(layout.overflow).toBe('ellipsis')
      if (i === 2) expect(layout.clipped).toBe(true)
    }
    await cards.nth(0).locator('h2').hover()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const longTitle = cards.nth(2).locator('h2')
    await longTitle.hover()
    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toHaveText(names[2])
    await expect(longTitle).toHaveAttribute('aria-describedby', 'asset-name-tooltip')
    const tooltipBounds = (await tooltip.boundingBox())!
    expect(tooltipBounds.x).toBeGreaterThanOrEqual(12)
    expect(tooltipBounds.x + tooltipBounds.width).toBeLessThanOrEqual(width - 12)
    expect(tooltipBounds.y).toBeGreaterThanOrEqual(12)
    expect(tooltipBounds.y + tooltipBounds.height).toBeLessThanOrEqual(height - 12)
    await tooltip.hover()
    await expect(tooltip).toBeVisible()
    await page.screenshot({ path: info.outputPath('asset-name-tooltip-' + width + '.png') })
    await page.mouse.move(0, 0)
    await expect(tooltip).toHaveCount(0)
    await longTitle.hover()
    await expect(tooltip).toHaveText(names[2])
    await page.keyboard.press('Escape')
    await expect(tooltip).toHaveCount(0)
    await page.mouse.move(0, 0)
    await longTitle.focus()
    await expect(tooltip).toHaveText(names[2])
    await page.getByRole('searchbox', { name: '搜尋素材', exact: true }).focus()
    await expect(tooltip).toHaveCount(0)
    await page.screenshot({ path: info.outputPath('asset-card-names-' + width + '.png') })
    await cards.nth(1).locator('.asset-cover').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: names[1], exact: true })).toBeVisible()
    const deltas = await dialog.locator('.asset-detail-create button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const svg = button.querySelector('svg')!,
          box = svg.getBBox(),
          frame = button.getBoundingClientRect()
        const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2).matrixTransform(
          svg.getScreenCTM()!,
        )
        return Math.abs(center.y - frame.y - frame.height / 2)
      }),
    )
    expect(Math.max(...deltas)).toBeLessThanOrEqual(0.3)
    await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  }
  expect(writes).toBe(0)
})

test('completed stage shows original dimensions, handles offline and does not import', async ({
  page,
  request,
}, info) => {
  const state = await (await request.get('/qa/state')).json()
  const artwork = await (await request.get('/api/artworks/' + state.artwork_id)).json()
  const before = (await (await request.get('/api/artworks')).json()).length
  await page.goto('/#/studio/checkpoint')
  // Earlier generation cases can leave a newer, engine-only result in the same fixture.
  const task = page.locator('.stage-job-choice select')
  await page.getByRole('button', { name: '查看全部', exact: true }).click()
  await task.selectOption(artwork.job_id)
  await expect(page.getByAltText('所選任務的生成結果')).toBeVisible()
  await expect(page.locator('.stage-dimensions')).toHaveText(artwork.width + ' × ' + artwork.height)
  await page
    .locator('.studio-advanced')
    .first()
    .evaluate((e: HTMLDetailsElement) => {
      e.open = true
    })
  const custom = page.getByText('自訂像素尺寸', { exact: true })
  await custom.click()
  await page.locator('#width').fill('768')
  await expect(page.locator('.stage-dimensions')).toHaveText(artwork.width + ' × ' + artwork.height)
  expect((await (await request.get('/api/artworks')).json()).length).toBe(before)
  await request.post('/qa/engine/offline')
  try {
    await page.reload()
    await page.getByRole('button', { name: '查看全部', exact: true }).click()
    await task.selectOption(artwork.job_id)
    await expect(page.getByAltText('所選任務的生成結果')).toBeVisible()
    await expect(page.locator('.studio-preview .canvas-import')).toHaveText('開啟作品庫')
    await expect(task).toHaveValue(artwork.job_id)
  } finally {
    await request.post('/qa/engine/uncertain')
  }
  await page.screenshot({
    path: info.outputPath('platform-stage-result-fixture.png'),
    fullPage: true,
  })
})

test('stage exposes unavailable output and recovers with retry', async ({ page }) => {
  let fail = true
  await page.route('**/api/jobs/*/results/0/image', async (route) => {
    if (fail) await route.fulfill({ status: 502, json: { detail: '原引擎離線，結果尚未保存。' } })
    else await route.continue()
  })
  await page.goto('/#/studio/checkpoint')
  await expect(
    page.getByRole('alert').filter({ hasText: '原引擎離線，結果尚未保存。' }),
  ).toBeVisible()
  fail = false
  await page.getByRole('button', { name: '重新讀取結果' }).click()
  await expect(page.getByAltText('所選任務的生成結果')).toBeVisible()
})

test('all model categories share layout and sync follows the selected category', async ({
  page,
}, info) => {
  const seen: string[] = []
  const base = { engine_url: 'http://mock-engine.invalid:8188', synced_at: null, sync_error: null }
  const item = {
    name: 'example.safetensors',
    version: 'v1',
    source_url: '',
    listed: true,
    architecture: 'sdxl',
    notes: '',
    metadata_updated_at: null,
  }
  await page.route(
    /\/api\/(loras|controlnets|reference-components|flux\/components)(\/sync)?$/,
    async (route) => {
      const url = new URL(route.request().url()),
        path = url.pathname
      if (route.request().method() === 'POST') seen.push(path)
      const body = path.includes('loras')
        ? { ...base, loras: [item] }
        : path.includes('controlnets')
          ? { ...base, controlnets: [{ ...item, kind: 'canny' }] }
          : path.includes('reference-components')
            ? {
                ...base,
                components: [
                  {
                    ...item,
                    role: 'ipadapter',
                    family: 'sdxl-plus-vit-h',
                    origin: 'user_registered',
                    captured_at: '',
                  },
                ],
              }
            : { ...base, groups: { diffusion_models: [item], text_encoders: [], vae: [] } }
      await route.fulfill({ json: body })
    },
  )
  await page.goto('/#/models')
  await expect(page.getByRole('button', { name: '清單', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  for (const [label, endpoint] of [
    ['LoRA', 'loras'],
    ['結構控制', 'controlnets'],
    ['元件', 'reference-components'],
    ['FLUX 元件', 'flux/components'],
  ]) {
    await page.getByRole('tab', { name: label, exact: true }).click()
    const panel = page.getByRole('tabpanel').filter({ visible: true })
    await expect(panel.locator('.model-collection.collection-list').first()).toBeVisible()
    await page.getByRole('button', { name: '同步' + label + '清單', exact: true }).click()
    await expect.poll(() => seen.at(-1)).toBe('/api/' + endpoint + '/sync')
    await page.getByRole('button', { name: '卡片', exact: true }).click()
    await expect(panel.locator('.model-collection.collection-cards').first()).toBeVisible()
    await page.getByRole('button', { name: '清單', exact: true }).click()
  }
  await page.getByRole('tab', { name: 'LoRA', exact: true }).click()
  await page
    .getByRole('tabpanel')
    .filter({ visible: true })
    .locator('.collection-details > summary')
    .click()
  await page.getByRole('button', { name: '編輯 LoRA 資料', exact: true }).click()
  await page.getByLabel('LoRA 版本', { exact: true }).fill('unsaved-value')
  await expect(page.getByRole('button', { name: '同步LoRA清單', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '卡片', exact: true }).click()
  await expect(page.getByLabel('LoRA 版本', { exact: true })).toHaveValue('unsaved-value')
  await page.getByRole('button', { name: '取消 LoRA 編輯', exact: true }).click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path: info.outputPath('platform-model-categories-fixture.png'),
    fullPage: true,
  })
})

test('asset detail keeps edits on cancelled close, saves, archives and restores focus', async ({
  page,
  request,
}, info) => {
  const editedTitle = '詳情測試素材 ' + Date.now()
  const state = await (await request.get('/qa/state')).json()
  await page.goto('/#/assets')
  const opener = page.locator('.asset-cover').first()
  await opener.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('link', { name: '另開原圖' })).toHaveAttribute('target', '_blank')
  const accessibility = await new AxeBuilder({ page }).include('.asset-dialog').analyze()
  expect(accessibility.violations).toEqual([])
  await expect(dialog.getByRole('button', { name: '關閉', exact: true })).toBeFocused()
  await expect(
    dialog.locator('.asset-detail-tools').getByRole('button', { name: '封存素材', exact: true }),
  ).toBeVisible()
  await expect(dialog.locator('.asset-technical-details')).not.toHaveAttribute('open', '')
  await dialog.locator('.asset-technical-details > summary').click()
  await expect(dialog.getByText(/正規化 v/)).toBeVisible()
  await dialog.getByRole('button', { name: '編輯素材資料', exact: true }).click()
  await dialog.getByLabel('素材名稱', { exact: true }).fill(editedTitle)
  await expect(dialog.getByRole('button', { name: '封存素材', exact: true })).toBeDisabled()
  page.once('dialog', (event) => event.dismiss())
  await page.keyboard.press('Escape')
  await expect(dialog.getByLabel('素材名稱', { exact: true })).toHaveValue(editedTitle)
  await dialog.getByRole('button', { name: '保存素材資料', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: editedTitle, exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '封存素材', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '還原素材', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: '還原素材', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '用於創作', exact: true })).toBeEnabled()
  await page.screenshot({
    path: info.outputPath('platform-asset-detail-fixture.png'),
    fullPage: true,
  })
  await dialog.getByRole('button', { name: '關閉', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('.asset-cover').first()).toBeFocused()
  expect(
    (await (await request.get('/api/assets/' + state.asset_id)).json()).revision,
  ).toBeGreaterThan(0)
})

test('asset detail fits desktop viewports and preserves square, portrait and landscape images', async ({
  page,
  request,
}, info) => {
  await page.goto('/qa/state')
  const samples = await page.evaluate(() =>
    [
      [512, 512],
      [384, 640],
      [768, 432],
    ].map(([width, height]) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')!
      context.fillStyle = '#416b60'
      context.fillRect(0, 0, width, height)
      return { width, height, png: canvas.toDataURL('image/png').split(',')[1]! }
    }),
  )
  const assets = []
  for (const sample of samples) {
    const response = await request.post(
      '/api/assets?filename=layout-' + sample.width + '-' + sample.height + '.png',
      {
        headers: { 'Content-Type': 'application/octet-stream' },
        data: Buffer.from(sample.png, 'base64'),
      },
    )
    expect(response.ok()).toBe(true)
    assets.push(await response.json())
  }
  const before = (await (await request.get('/qa/state')).json()).prompts
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/assets')
    for (const asset of assets) {
      const cover = page.locator('[data-asset-cover="' + asset.id + '"]')
      await cover.click()
      const dialog = page.getByRole('dialog'),
        image = dialog.locator('.asset-detail-image img')
      await expect(image).toBeVisible()
      await expect
        .poll(() =>
          image.evaluate(
            (element: HTMLImageElement) => element.complete && element.naturalWidth > 0,
          ),
        )
        .toBe(true)
      expect(
        await image.evaluate((element: HTMLImageElement) => [
          element.naturalWidth,
          element.naturalHeight,
        ]),
      ).toEqual([asset.width, asset.height])
      expect(await image.evaluate((element) => getComputedStyle(element).objectFit)).toBe('contain')
      const bounds = await dialog.boundingBox()
      expect(bounds!.x).toBeGreaterThanOrEqual(0)
      expect(bounds!.y).toBeGreaterThanOrEqual(0)
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height)
      expect(
        await dialog.evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
      ).toBe(true)
      const stage = await dialog.locator('.asset-detail-canvas').boundingBox(),
        frame = await image.boundingBox()
      expect(frame!.x).toBeGreaterThanOrEqual(stage!.x)
      expect(frame!.y).toBeGreaterThanOrEqual(stage!.y)
      expect(frame!.x + frame!.width).toBeLessThanOrEqual(stage!.x + stage!.width)
      expect(frame!.y + frame!.height).toBeLessThanOrEqual(stage!.y + stage!.height)
      const actions = ['關閉', '用於創作', '編輯素材資料']
      for (const name of actions) {
        const button = dialog.getByRole('button', { name, exact: true })
        await expect(button).toBeVisible()
        expect(
          (await button.boundingBox())!.y + (await button.boundingBox())!.height,
        ).toBeLessThanOrEqual(height)
      }
      await dialog.getByRole('button', { name: '編輯素材資料', exact: true }).click()
      await expect(
        dialog.getByRole('button', { name: '保存素材資料', exact: true }),
      ).toBeInViewport()
      await dialog.getByRole('button', { name: '取消編輯', exact: true }).click()
      await dialog.getByRole('button', { name: '關閉', exact: true }).click()
      await expect(cover).toBeFocused()
    }
    await page.locator('[data-asset-cover="' + assets[0].id + '"]').click()
    await page.screenshot({ path: info.outputPath('asset-detail-' + width + '.png') })
    await page.keyboard.press('Escape')
  }
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
})

test('asset revision conflict retains dialog edits and prevents silent replacement', async ({
  page,
  request,
}) => {
  const listing = await (await request.get('/api/library/assets?scope=active&limit=40')).json()
  const item = listing.items[0]
  await page.goto('/#/assets')
  await page.locator('[data-asset-cover="' + item.id + '"]').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '編輯素材資料', exact: true }).click()
  await dialog.getByLabel('素材名稱', { exact: true }).fill('尚未保存的編輯')
  const external = await request.put('/api/assets/' + item.id, {
    data: {
      title: '另一視窗更新 ' + Date.now(),
      purpose: item.purpose,
      archived: false,
      revision: item.revision,
    },
  })
  expect(external.ok()).toBe(true)
  await dialog.getByRole('button', { name: '保存素材資料', exact: true }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByLabel('素材名稱', { exact: true })).toHaveValue('尚未保存的編輯')
  page.once('dialog', (event) => event.dismiss())
  await page.evaluate(() => {
    location.hash = '#/models'
  })
  await expect(dialog).toBeVisible()
})
