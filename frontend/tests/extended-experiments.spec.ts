import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { expandDetails, loadCheckpointDraft } from './checkpoint-studio'

for (const width of [1440, 390]) {
  test.describe(`${width}px R06`, () => {
    test.use({ viewport: { width, height: 900 } })
    test('new axes round trip, manual load and traced result', async ({ page, request }, info) => {
      expect((await request.post('/qa/extended-models')).ok()).toBe(true)
      const before = await (await request.get('/qa/state')).json()
      const title = 'R06 ' + randomUUID()
      try {
        const creation = await (
          await request.get('/api/artworks/' + before.artwork_id + '/creation-settings')
        ).json()
        const settings = {
          ...creation.settings,
          title,
          width: 64,
          height: 64,
          workflow_mode: width === 390 ? 'image2image' : 'text2image',
          image_asset_id: width === 390 ? before.asset_id : null,
          reference_ids: width === 390 ? [before.asset_id] : [],
          reference_resize: 'fit',
          denoise: 0.45,
        }
        expect((await request.post('/api/drafts', { data: settings })).ok()).toBe(true)
        await loadCheckpointDraft(page, title)
        await page.goto('/#/experiments')
        const area = page.locator('.experiment-workspace')
        const style = (name: string) =>
          page.locator('.app-topbar').getByRole('button', { name, exact: true })
        const initial = width === 390 ? '簡潔模式' : '完整模式'
        await style(initial).click()
        await expandDetails(area.locator('.experiment-planner'))
        await page.locator('#experiment-title').fill(title)
        for (const [axis, values] of [
          ['sampler_name', ['euler', 'dpmpp_2m']],
          ['scheduler', ['normal', 'karras']],
          ['checkpoint', ['demo.safetensors', 'alternate.safetensors']],
        ] as const) {
          await expandDetails(area.locator('.experiment-planner'))
          await page.locator('#experiment-axis').selectOption(axis)
          await page.locator('#experiment-values').fill(JSON.stringify(values))
          await area.getByRole('button', { name: '預覽比較方案', exact: true }).click()
          await expect(area.locator('.comparison-grid .variant')).toHaveCount(2)
          await expandDetails(area.locator('.experiment-planner'))
          await expandDetails(area.locator('.comparison-metadata'))
          await expect(area.getByRole('region', { name: '參數比較預覽' })).toContainText(
            '預計 2 次生成',
          )
        }
        await expandDetails(area.locator('.comparison-metadata'))
        await area.getByText('模型登記快照（非權重驗證）', { exact: true }).click()
        await expect(area.getByRole('region', { name: '參數比較預覽' })).toContainText(
          'fixture-r06-2',
        )
        await expandDetails(area.locator('.saved-experiments'))
        const saving = page.waitForResponse(
          (r) => r.url().endsWith('/api/experiments/plans') && r.request().method() === 'POST',
        )
        await area.getByRole('button', { name: '保存目前預覽方案', exact: true }).click()
        const savedResponse = await saving
        expect(savedResponse.ok(), await savedResponse.text()).toBe(true)
        const record = await savedResponse.json()
        expect(record.plan.schema_version).toBe(2)
        const matrix = area.locator('.comparison-summary')
        await expect(matrix).toContainText('變因 · 模型')
        await expect(matrix).not.toContainText('固定 模型')
        await expect(matrix).toContainText('固定 Seed ' + record.plan.baseline.seed)
        await style(width === 390 ? '完整模式' : '簡潔模式').click()
        await expect(matrix).toContainText(title)
        await style(initial).click()
        await expandDetails(matrix.locator(':scope > details'))
        await expect(matrix.locator('tbody tr td:nth-child(3)')).toHaveText([
          'demo.safetensors',
          'alternate.safetensors',
        ])
        await expect(area.locator('.comparison-progress')).toContainText('已完成 0 / 2 組')
        await expect(matrix.locator('tbody tr td:nth-child(4)')).toHaveText(
          record.plan.variants.map((v: { settings: { seed: string } }) => v.settings.seed),
        )
        await area.getByRole('button', { name: '匯出比較方案 JSON', exact: true }).click()
        const downloaded = page.waitForEvent('download')
        await area.getByRole('link', { name: '下載上次匯出的比較方案' }).click()
        const download = await downloaded
        const path = info.outputPath('comparison-v2.json')
        await download.saveAs(path)
        const exported = JSON.parse(await readFile(path, 'utf8'))
        expect(exported.model_snapshots).toEqual(record.plan.model_snapshots)
        let releaseReload!: () => void
        const reloadGate = new Promise<void>((resolve) => {
          releaseReload = resolve
        })
        const savedUrl = '**/api/experiments/plans/' + record.id
        await page.route(savedUrl, async (route) => {
          await reloadGate
          await route.continue()
        })
        await area.getByRole('button', { name: '重載比較方案 ' + title, exact: true }).click()
        await expect(page.locator('#experiment-import-file')).toBeDisabled()
        releaseReload()
        await expect(page.locator('#draft-title')).toHaveValue(title)
        await expect(page.locator('#experiment-import-file')).toBeEnabled()
        await page.unroute(savedUrl)
        await page.locator('#experiment-import-file').setInputFiles(path)
        await expect(page.getByLabel('或貼上比較方案 JSON', { exact: true })).toHaveValue(
          await readFile(path, 'utf8'),
        )
        await area.getByRole('button', { name: '驗證並預覽比較文件', exact: true }).click()
        await area.getByRole('button', { name: '使用此方案預覽', exact: true }).click()
        await expect(page.locator('#draft-title')).toHaveValue(title)
        // Reopen saved source before manual load so the job has an explicit association.
        await area.getByRole('button', { name: '重載比較方案 ' + title, exact: true }).click()
        const load = (id: number) =>
          area.getByRole('button', { name: '載入比較設定 variant-' + id, exact: true })
        await area.getByLabel('顯示封存方案').check()
        await area.getByRole('button', { name: '封存比較方案 ' + title }).click()
        await expect(load(2)).toBeDisabled()
        await area.getByRole('button', { name: '還原比較方案 ' + title }).click()
        await load(2).click()
        await expect(page).toHaveURL(/#\/studio\/checkpoint$/)
        const link = page.getByRole('region', { name: '目前比較組關聯' })
        await expect(link).toContainText('variant-2')
        await expect(page.locator('#draft-model')).toHaveJSProperty(
          'value',
          'alternate.safetensors',
        )
        await link.getByRole('button', { name: /解除比較關聯/ }).click()
        await expect(link).toHaveCount(0)
        await expect(page.locator('#draft-model')).toHaveJSProperty(
          'value',
          'alternate.safetensors',
        )
        await page.goto('/#/experiments')
        await load(1).click()
        await expect(page).toHaveURL(/#\/studio\/checkpoint$/)
        await expect(page.locator('#draft-title')).toHaveValue(
          record.plan.variants[0].settings.title,
        )
        expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
        await expect(link).toContainText('variant-1')
        await page.locator('#draft-prompt').fill('temporary edits')
        page.once('dialog', (d) => d.dismiss())
        await link.getByRole('button', { name: '還原原組設定' }).click()
        await expect(page.locator('#draft-prompt')).toHaveValue('temporary edits')
        page.once('dialog', (d) => d.accept())
        await link.getByRole('button', { name: '還原原組設定' }).click()
        await expect(page.locator('#draft-prompt')).toHaveValue(
          record.plan.variants[0].settings.prompt,
        )
        await expect(link).toContainText('符合原比較組')
        await page.screenshot({ path: info.outputPath('loaded.png'), fullPage: true })
        await request.post('/qa/engine/success')
        const generating = page.waitForResponse(
          (r) => r.url().endsWith('/api/generate') && r.request().method() === 'POST',
        )
        await page.getByRole('button', { name: '生成圖片', exact: true }).click()
        const submitted = await generating
        expect(submitted.ok(), await submitted.text()).toBe(true)
        const body = submitted.request().postDataJSON()
        expect(body.experiment).toEqual({
          plan_id: record.id,
          plan_sha256: record.plan.plan_sha256,
          variant_id: 'variant-1',
        })
        await expect
          .poll(
            async () =>
              (await (await request.post('/api/jobs/' + body.request_id + '/refresh')).json())
                .status,
          )
          .toBe('completed')
        const imported = await request.post('/api/jobs/' + body.request_id + '/artworks')
        expect(imported.ok(), await imported.text()).toBe(true)
        await page.goto('/#/experiments')
        await expandDetails(area.locator('.comparison-history'))
        await area.getByRole('button', { name: '重讀已保存結果', exact: true }).click()
        await expect(area.locator('.result-group').first()).toContainText('已完成')
        await expect(area.locator('.result-group').nth(1)).toContainText('尚無關聯任務')
        await expect(area.locator('.comparison-progress')).toContainText('已完成 1 / 2 組')
        await expect(load(1)).toBeEnabled()
        await area.getByRole('button', { name: '準備比較結果報告' }).click()
        await expect(area.getByRole('link', { name: '下載本次比較結果報告 JSON' })).toBeVisible()
        const report = await request.get(
          '/api/experiments/plans/' +
            record.id +
            '/report?expected_plan_sha256=' +
            record.plan.plan_sha256,
        )
        expect(report.ok(), await report.text()).toBe(true)
        expect(
          (await report.json()).variants[0].runs[0].experiment_context.expected_model_metadata,
        ).toEqual(record.plan.model_snapshots[0])
        expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts + 1)
        await area.getByRole('region', { name: '比較方案的已保存結果' }).scrollIntoViewIfNeeded()
        await page.screenshot({ path: info.outputPath('results.png') })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        )
      } finally {
        await request.post('/qa/engine/uncertain')
        await request.post('/qa/extended-models/reset')
      }
    })
  })
}

test('quick comparison labels A and B and keeps missing values separate from known differences', async ({
  page,
  request,
}, info) => {
  const { items, group } = await (await request.post('/qa/artwork-set')).json()
  const before = await (await request.get('/qa/state')).json()
  await page.route('**/api/artworks/' + items[1].id, async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    json.experiment_context = {
      plan_title: 'Steps demo',
      case_id: 'current',
      variant_id: 'variant-2',
      axis: 'steps',
      value: 16,
    }
    json.parameters.cfg = null
    json.model_version = null
    await route.fulfill({ response, json })
  })
  await page.goto('/#/experiments')
  const dialog = page.getByRole('dialog', { name: '選擇兩張作品' })
  await page.getByRole('button', { name: '選擇兩張作品' }).click()
  await dialog.getByRole('searchbox').fill(group)
  await dialog.getByRole('searchbox').press('Enter')
  const pick = (i: number) =>
    dialog.getByRole('button', { name: '選擇作品 ' + items[i].title, exact: true })
  await pick(0).click()
  await expect(pick(0)).toHaveAttribute('aria-pressed', 'true')
  await pick(1).click()
  const region = page.locator('.quick-compare .comparison')
  await expect(region.locator('article h3')).toHaveText([
    'A · ' + items[0].title,
    'B · ' + items[1].title,
  ])
  const cells = (text: string) =>
    region
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: text, exact: true }) })
      .getByRole('cell')
  await expect(cells('Seed（不同）')).toHaveText(['18446744073709551615', '18446744073709551614'])
  await expect(cells('Steps（不同）')).toHaveText(['12', '16'])
  await expect(cells('模型（不同）')).toHaveText(
    items.slice(0, 2).map((item: { checkpoint: string }) => item.checkpoint),
  )
  await expect(cells('方案變因')).toHaveText(['未知／未設定', 'steps = 16'])
  await expect(cells('CFG')).toHaveText(['5', '未知／未設定'])
  await expect(cells('提交時版本')).toHaveText(['fixture-v03', '未知／未設定'])
  await expect(region.locator('.footnote')).toContainText('Seed')
  await expect(region.locator('.footnote')).not.toContainText('CFG')
  await expect(region.locator('.image-differences')).toHaveText([/Steps · 12/, /Steps · 16/])
  await expect(region.locator('.image-differences span').filter({ hasText: 'CFG' })).toHaveCount(0)
  for (const [width, style] of [
    [1440, '簡潔模式'],
    [390, '完整模式'],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.locator('.app-topbar').getByRole('button', { name: style }).click()
    await expect(region.locator('article img')).toHaveCount(2)
    await expect(region.locator('article img').first()).toHaveJSProperty('naturalWidth', 128)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
    await page.screenshot({ path: info.outputPath('pair-' + width + '.png') })
  }
  await page.getByRole('button', { name: '重新選擇作品' }).click()
  await dialog.getByRole('button', { name: '取消' }).click()
  await expect(region.locator('article img')).toHaveCount(2)
  await region.getByRole('button', { name: '預覽及評分：' + items[1].title }).click()
  await expect(page.locator('.artwork-dialog .preview-image img')).toHaveAttribute(
    'src',
    '/api/artworks/' + items[1].id + '/image',
  )
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before.prompts)
})
