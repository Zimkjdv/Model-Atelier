import { randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

for (const width of [1440, 390]) {
  test(`human review, version conflicts and train-only export at ${width}px`, async ({
    page,
    request,
  }) => {
    const fixture = await (await request.post('/qa/training-review')).json()
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/#/training')
    await page.locator('.training-dataset-management > summary').click()
    await page.getByLabel('原圖來源目錄', { exact: true }).fill(fixture.source_root)
    await page.getByLabel('資料清單 JSON', { exact: true }).setInputFiles({
      name: 'dataset.json',
      mimeType: 'application/json',
      buffer: Buffer.from(fixture.manifest_json),
    })
    await page.getByRole('button', { name: '匯入待審查清單', exact: true }).click()
    await expect(page.getByRole('img', { name: '審查原圖 img-0001' })).toBeVisible()
    await page.getByRole('button', { name: '2 匯出資料包 建立固定版本', exact: true }).click()
    await expect(page.getByText('仍有待審查項目', { exact: true })).toBeVisible()
    await expect(
      page.getByRole('button', { name: '匯出已審查訓練資料包', exact: true }),
    ).toBeDisabled()
    await page.getByRole('button', { name: '1 審查資料 補齊描述與來源', exact: true }).click()
    await page.locator('.review-extra-fields > summary').click()
    await page.getByLabel('內容標註', { exact: true }).fill('flat red geometric illustration')
    await page.getByLabel('標註狀態', { exact: true }).selectOption('approved')
    await page.getByLabel('標註審查人', { exact: true }).fill('synthetic reviewer')
    await page.getByLabel('訓練用途紀錄', { exact: true }).selectOption('recorded')
    await page
      .getByLabel('來源用途依據', { exact: true })
      .fill('Self-authored fixture; no artist image.')
    await page.getByLabel('來源審查人', { exact: true }).fill('synthetic reviewer')
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.getByRole('button', { name: '設定', exact: true }).click()
    await expect(page).toHaveURL(/#\/training$/)
    await page.locator('.training-version-management > summary').click()
    await page.getByRole('button', { name: '保存新版本', exact: true }).click()
    await expect(page.getByText('已保存 · 修訂 2', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '2 匯出資料包 建立固定版本', exact: true }).click()
    await expect(page.getByText('資料出口檢查通過', { exact: true })).toBeVisible()
    await page.locator('.training-export-details > summary').click()
    await expect(
      page.locator('.training-export-details').getByText(/缺少獨立最終評估圖/),
    ).toBeVisible()
    let exports = 0
    await page.route('**/api/training/datasets/*/exports', async (route) => {
      exports++
      await route.fetch()
      await route.abort('failed')
    })
    await page.getByRole('button', { name: '匯出已審查訓練資料包', exact: true }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await page.getByRole('button', { name: '查回原匯出結果', exact: true }).click()
    await expect(page.getByText(/匯出狀態：completed/)).toBeVisible()
    expect(exports).toBe(1)
    const list = (await (await request.get('/api/training/datasets')).json()).datasets
    const item = list.find((v: { id: string }) => page.url().includes(v.id)) || list[0]
    const old = await (await request.get(`/api/training/datasets/${item.id}?revision=1`)).json()
    expect(old.dataset.images[0].caption.status).toBe('pending')
    await page.getByRole('button', { name: '1 審查資料 補齊描述與來源', exact: true }).click()
    await page.getByLabel('內容標註', { exact: true }).fill('keep local edit')
    await page.route('**/api/training/datasets/*', async (route) => {
      if (route.request().method() === 'PUT')
        await route.fulfill({ status: 409, json: { detail: '資料已在其他視窗更新' } })
      else await route.continue()
    })
    await page.getByRole('button', { name: '保存新版本', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('資料已在其他視窗更新')
    await expect(page.getByLabel('內容標註', { exact: true })).toHaveValue('keep local edit')
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect(accessibility.violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('guided review keeps edits and filters, exports a pinned revision and explains collapsed blockers', async ({
  page,
  request,
}, info) => {
  const fixture = await (await request.post('/qa/training-review')).json()
  const manifest = JSON.parse(fixture.manifest_json)
  for (const image of manifest.images) {
    if (image.id === 'img-0001') {
      image.split = 'validation'
      continue
    }
    image.split = 'train'
    image.exclusion_reason = ''
    Object.assign(image.provenance, {
      training_use: 'recorded',
      usage_note: 'Self-authored test fixture',
      reviewed_by: 'fixture reviewer',
    })
    if (image.id !== 'img-0002')
      Object.assign(image.caption, {
        content: 'solid color',
        status: 'approved',
        reviewed_by: 'fixture reviewer',
      })
  }
  const response = await request.post('/api/training/datasets', {
    data: {
      request_id: randomUUID(),
      source_root: fixture.source_root,
      manifest_json: JSON.stringify(manifest),
    },
  })
  expect(response.ok(), await response.text()).toBe(true)
  const record = await response.json()
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.url().includes('/api/training/'))
      writes.push(r.method() + ' ' + new URL(r.url()).pathname)
  })
  await page.goto('/#/training')
  const mode = (name: string) =>
    page.locator('.app-topbar').getByRole('button', { name, exact: true })
  await expect(page.getByRole('group', { name: '訓練階段' }).getByRole('button')).toHaveCount(4)
  await page.locator('.training-dataset-management > summary').click()
  await page.locator('[data-dataset-id="' + record.id + '"]').click()
  const pending = page.getByLabel('只顯示待補項目')
  await expect(pending).toBeChecked()
  await expect(page.locator('.image-choices button')).toHaveCount(1)
  await page.getByRole('button', { name: '下一張有阻擋缺項' }).click()
  await expect(page.locator('#training-image-editor')).toBeFocused()
  await expect(page.getByRole('img', { name: '審查原圖 img-0002' })).toBeVisible()
  await expect(page.locator('.review-blockers')).toContainText('內容標註尚未完成審查')
  const caption = page.getByLabel('內容標註', { exact: true })
  const progress = page.getByRole('progressbar', { name: '訓練候選標註審查進度' })
  await caption.fill('green rectangle')
  await mode('完整模式').click()
  await page.getByLabel('搜尋圖片').fill('0002')
  await page.getByLabel('篩選圖片用途').selectOption('train')
  await page.getByLabel('標註狀態', { exact: true }).selectOption('approved')
  await page.getByLabel('標註審查人', { exact: true }).fill('fixture reviewer')
  await mode('簡潔模式').click()
  await expect(pending).toBeChecked()
  await expect(caption).toHaveValue('green rectangle')
  await expect(progress).toHaveAttribute('value', '1')
  await expect(page.locator('.training-image-form h2')).toHaveText('圖片 2 / 3')
  await mode('完整模式').click()
  await expect(page.getByLabel('搜尋圖片')).toHaveValue('0002')
  await expect(page.getByLabel('篩選圖片用途')).toHaveValue('train')
  await expect(page.getByLabel('標註狀態', { exact: true })).toHaveValue('approved')
  await expect(page.locator('.review-identity')).toContainText(record.manifest_sha256)
  await expect(page.locator('.review-identity')).toContainText(fixture.source_root)
  await mode('簡潔模式').click()
  expect(writes).toEqual([])
  await page.getByRole('button', { name: '保存並看下一張' }).click()
  await expect(page.locator('.training-image-form h2')).toHaveText('圖片 3 / 3')
  await expect(progress).toHaveAttribute('value', '2')
  await expect(page.locator('.review-export-status')).toHaveText('資料出口：檢查通過')
  await page.getByRole('button', { name: /2 匯出資料包/ }).click()
  const exporting = page.waitForResponse((r) =>
    r.url().endsWith('/datasets/' + record.id + '/exports'),
  )
  await page.getByRole('button', { name: '匯出已審查訓練資料包' }).click()
  const bundle = await (await exporting).json()
  expect(bundle.revision).toBe(2)
  await page.getByRole('button', { name: '帶入此資料包準備訓練' }).click()
  await expect(page.getByLabel('已封存資料包', { exact: true })).toHaveValue(bundle.request_id)
  await expect(page.locator('.bundle-info')).toContainText(bundle.manifest_sha256)
  await expect(page.locator('.bundle-info')).toContainText(bundle.path)
  await mode('完整模式').click()
  await page.getByLabel('訓練名稱', { exact: true }).fill('pinned synthetic training')
  await page.getByLabel('總更新步數').fill('0')
  await mode('簡潔模式').click()
  await expect(page.getByLabel('總更新步數')).toBeHidden()
  await expect(page.locator('.prepare-issues')).toContainText('總更新步數')
  await page.screenshot({ path: info.outputPath('prepare.png') })
  await page.getByRole('button', { name: '準備新 run（不開始訓練）' }).click()
  await expect(page.getByLabel('總更新步數')).toBeVisible()
  await page.getByLabel('總更新步數').fill('12')
  await expect(page.locator('.prepare-issues')).toHaveCount(0)
  expect(writes).toEqual([
    'PUT /api/training/datasets/' + record.id,
    'POST /api/training/datasets/' + record.id + '/exports',
  ])
})
