import { expect, test } from '@playwright/test'

const engine = 'http://127.0.0.1:8188'
const workflowId = 'krea2-turbo-text2image-v1'
const firstId = '37b30ee3-bb79-453d-8beb-4accc00c0101'
const firstSettings = {
  workflow_id: workflowId,
  engine_url: engine,
  title: 'Krea 2 草稿',
  prompt: 'Blue teapot.',
  width: 1024,
  height: 1280,
  seed: '18446744073709551615',
}
const completed = {
  id: firstId,
  workflow_id: workflowId,
  checkpoint: 'Krea 2',
  status: 'completed',
  created_at: '2026-12-02T01:00:00Z',
  revision: 1,
}

test('Krea 2 preserves completed-image settings during queue and failure', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 1280
    return canvas.toDataURL().split(',')[1]
  })
  await page.route('**/api/krea2/readiness', route=>route.fulfill({json:{id:workflowId,ready:true,engine_url:engine}}))
  await page.route('**/api/settings', (route) => route.fulfill({ json: { comfy_url: engine } }))
  await page.route('**/api/library/jobs?workflow=krea2&limit=40', (route) =>
    route.fulfill({ json: { items: [completed] } }),
  )
  await page.route('**/api/krea2/jobs/*/creation-settings', (route) =>
    route.fulfill({ json: { settings: firstSettings } }),
  )
  await page.route('**/api/jobs/*/results', (route) =>
    route.fulfill({ json: { items: [{ saved: false }] } }),
  )
  await page.route('**/api/jobs/*/results/0/image', (route) =>
    route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(png, 'base64'),
    }),
  )
  await page.route('**/api/jobs/*/events', (route) =>
    route.fulfill({ contentType: 'text/event-stream', body: ': pending\n\n' }),
  )
  let dispatches = 0
  let resolvedId = ''
  await page.route('**/api/krea2/generate', (route) => {
    dispatches++
    const body = route.request().postDataJSON()
    expect(body.seed).toBe(firstSettings.seed)
    expect(body.width).toBe(1280)
    expect(body.height).toBe(1024)
    resolvedId = body.request_id
    return route.fulfill({
      json: { ...completed, id: resolvedId, status: 'queued' },
    })
  })
  await page.route('**/api/jobs/*/refresh', (route) =>
    route.fulfill({
      json: {
        ...completed,
        id: resolvedId,
        status: 'failed',
        revision: 2,
        error: '測試引擎錯誤',
      },
    }),
  )

  await page.goto('/#/studio/krea2')
  const studio = page.getByRole('region', { name: 'Krea 2 創作工作台' })
  const title = studio.getByRole('heading', { name: 'Krea 2 Turbo' })
  await expect(title).toBeVisible()
  const toolbar = (await page.locator('.studio-navigation').boundingBox())!
  expect((await title.boundingBox())!.y).toBeGreaterThan(toolbar.y + toolbar.height)
  const preview = studio.getByRole('region', { name: 'Krea 2 成圖預覽' })
  const image = preview.getByRole('img', { name: 'Krea 2 生成結果' })
  await expect(image).toBeVisible()
  await expect(image).toHaveCSS('object-fit', 'contain')
  await preview.getByRole('button', { name: '沿用這張的設定' }).click()
  await expect(studio.getByLabel('固定 seed')).toHaveValue(firstSettings.seed)
  await studio.getByRole('textbox', {name:'實際生成提示詞'}).fill('A blue teapot with warm sunlight.')
  await studio.getByRole('group',{name:'比例與尺寸'}).getByRole('button',{name:'1280 × 1024'}).click()
  await expect(preview.getByText('1024 × 1280')).toBeVisible()
  await expect(preview.getByText(firstSettings.seed)).toBeVisible()
  const generate = studio.getByRole('button', { name: '生成一張' })
  await expect(generate).toBeInViewport({ ratio: 1 })
  const position = (await generate.boundingBox())!.y
  await studio.getByText('取樣與模型元件').click()
  await studio.getByText('草稿', { exact: true }).click()
  const scroll = studio.getByRole('region', { name: 'Krea 2 設定' })
  await scroll.evaluate((node) => {
    node.scrollTop = node.scrollHeight
  })
  expect((await generate.boundingBox())!.y).toBeCloseTo(position, 0)
  await generate.focus()
  await expect(generate).toBeFocused()
  await generate.press('Enter')
  await expect(studio.getByText('等待生成', { exact: true })).toBeVisible()
  await expect(image).toBeVisible()
  await studio.getByRole('button', { name: '查詢狀態' }).click()
  await expect(studio.getByText('測試引擎錯誤')).toBeVisible()
  await expect(image).toBeVisible()
  await expect(preview.getByText('1024 × 1280')).toBeVisible()
  expect(dispatches).toBe(1)

  await page.setViewportSize({ width: 390, height: 850 })
  await expect(generate).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
