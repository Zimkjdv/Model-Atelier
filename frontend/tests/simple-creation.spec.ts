import { test, expect, type APIRequestContext, type Dialog } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'

const animagine = JSON.parse(await readFile('../models/animagine-xl-4.0-opt.json', 'utf8'))
const pony = JSON.parse(await readFile('../models/pony-v6-xl.json', 'utf8'))
let original: Record<string, unknown>
let engine: string

test.beforeEach(async ({ request }) => {
  const catalog = await (await request.get('/api/models')).json()
  engine = catalog.engine_url
  original = catalog.models.find((item: { name: string }) => item.name === 'demo.safetensors')
  await request.post('/qa/simple-creation')
  await request.post('/qa/engine/success')
})
test.afterEach(async ({ request }) => {
  await request.put('/api/models/metadata', {
    data: {
      engine_url: engine,
      name: 'demo.safetensors',
      architecture: original.architecture,
      sha256: original.sha256,
      version: original.version,
    },
  })
  await request.post('/qa/simple-creation?enabled=false')
  await request.post('/qa/flux-extensions?enabled=false')
  await request.post('/api/engine/capabilities/sync')
})
async function register(request: APIRequestContext, manifest = animagine) {
  const result = await request.put('/api/models/metadata', {
    data: {
      engine_url: engine,
      name: 'demo.safetensors',
      architecture: 'sdxl',
      sha256: manifest.sha256,
    },
  })
  expect(result.ok()).toBeTruthy()
  await request.post('/api/engine/capabilities/sync')
}

test('selected family is ready without unrelated catalogs and a slow earlier selection', async ({
  page,
  request,
}) => {
  await register(request)
  await request.post('/qa/krea2')
  await request.post('/qa/simple-style')
  const before = (await (await request.get('/qa/state')).json()).prompts
  const originalFlux = await (await request.get('/api/flux/components')).json()
  let releaseFlux = () => {}
  const fluxGate = new Promise<void>((resolve) => (releaseFlux = resolve))
  const requests: string[] = []
  const relevant = new Set([
    '/api/models',
    '/api/engine/capabilities',
    '/api/flux/components',
    '/api/reference-components',
    '/api/krea2/readiness',
    '/api/loras',
  ])
  page.on('request', (read) => {
    const path = new URL(read.url()).pathname
    if (relevant.has(path)) requests.push(path)
  })
  await page.route('**/api/flux/components', async (route) => {
    await fluxGate
    await route.fulfill({ json: originalFlux }).catch(() => {})
  })
  try {
    await page.goto('/#/studio/simple')
    const load = page.getByRole('button', { name: '載入起始配方', exact: true })
    const cards = page.getByRole('group', { name: '起始配方', exact: true })
    await expect(load).toBeEnabled()
    expect(requests.slice().sort()).toEqual(['/api/engine/capabilities', '/api/models'])
    const fluxRequested = page.waitForRequest('**/api/flux/components')
    await cards.getByRole('button').filter({ hasText: 'FLUX 插畫實驗' }).click()
    await fluxRequested
    await expect(load).toBeDisabled()
    await cards.getByRole('button', { name: /Krea 2 Turbo/ }).click()
    await expect(load).toBeEnabled()
    expect(requests.slice(2)).toEqual(['/api/flux/components', '/api/krea2/readiness'])
    releaseFlux()
    await page
      .getByRole('group', { name: '畫風控制任務' })
      .getByRole('button', { name: /參考一張圖片的畫風/ })
      .click()
    await expect(load).toBeEnabled()
    expect(requests.slice(4).sort()).toEqual([
      '/api/engine/capabilities',
      '/api/models',
      '/api/reference-components',
    ])
    await load.click()
    await expect(page.locator('#simple-prompt')).toHaveValue(/bookshop/)
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  } finally {
    releaseFlux()
    await request.post('/qa/krea2?enabled=false')
    await request.post('/qa/simple-style?enabled=false')
  }
})

test('first creation opens simple mode, remembers selection and keeps explicit advanced URLs', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/system')
  await page
    .getByRole('navigation')
    .getByRole('button', { name: '創作工作台', exact: true })
    .click()
  await expect(page).toHaveURL(/#\/studio\/simple$/)
  await expect(page.getByRole('tab', { name: '簡易創作', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(
    page.getByRole('group', { name: '起始配方', exact: true }).getByRole('button'),
  ).toHaveCount(4)
  await page.getByRole('tab', { name: '進階工作台', exact: true }).click()
  await expect(page.locator('#draft-prompt')).toBeVisible()
  await page.getByRole('navigation').getByRole('button', { name: '系統資訊', exact: true }).click()
  await page.reload()
  await page
    .getByRole('navigation')
    .getByRole('button', { name: '創作工作台', exact: true })
    .click()
  await expect(page).toHaveURL(/#\/studio\/checkpoint$/)
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page.goBack()
  await expect(page.locator('#draft-prompt')).toBeVisible()
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
})

test('Krea 2 recipe checks prerequisites, recovers the original request and preserves settings', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/qa/state')).json()).prompts
  await request.post('/qa/krea2?enabled=false')
  try {
    await page.setViewportSize({ width: 390, height: 850 })
    await page.goto('/#/studio/simple')
    const card = page
      .getByRole('group', { name: '起始配方', exact: true })
      .getByRole('button', { name: /Krea 2 Turbo/ })
    await card.click()
    await expect(card).toContainText('元件或節點未就緒')
    const load = page.getByRole('button', { name: '套用後修改', exact: true })
    await expect(load).toBeDisabled()
    await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeDisabled()

    await request.post('/qa/krea2')
    await page.getByRole('button', { name: '重新檢查', exact: true }).click()
    await expect(card).toContainText('可載入配方')
    await load.click()
    const ratios = page.getByRole('group', { name: '比例', exact: true })
    await expect(ratios.getByRole('button')).toHaveText(['1:1', '4:5', '5:4'])
    await ratios.getByRole('button', { name: '4:5' }).click()
    const description = 'A blue ceramic teapot and a lemon on a white table.'
    await page.locator('#simple-prompt').fill(description)
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)

    const requests: Record<string, unknown>[] = []
    await page.route('**/api/krea2/generate', async (route) => {
      requests.push(route.request().postDataJSON())
      const response = await route.fetch()
      expect(response.ok()).toBeTruthy()
      if (requests.length === 1) await route.abort()
      else await route.fulfill({ response })
    })
    await page.getByRole('button', { name: '生成圖片', exact: true }).click()
    await page.getByRole('button', { name: '恢復原提交請求', exact: true }).click()
    await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeEnabled()
    expect(requests).toHaveLength(2)
    expect(requests[1]).toEqual(requests[0])
    expect(requests[0]).toMatchObject({
      workflow_id: 'krea2-turbo-text2image-v1',
      template_selection: { template_id: 'krea2', template_version: 1 },
      prompt: description,
      seed: '594361197674106',
      width: 1024,
      height: 1280,
    })
    const id = requests[0]!.request_id
    await page.getByRole('button', { name: /^(任務與歷史資訊|查看全部)$/ }).click()
    await page.getByRole('button', { name: '更新任務狀態', exact: true }).click()
    await expect(page.getByRole('img', { name: '所選任務的生成結果' })).toBeVisible()
    await page.getByRole('button', { name: '存入作品庫', exact: true }).click()
    await expect(page.getByRole('button', { name: '已存入作品庫', exact: true })).toBeDisabled()
    const original = await request.get(`/api/krea2/jobs/${id}/creation-settings`)
    expect(original.ok()).toBeTruthy()
    expect((await original.json()).template_context).toMatchObject({
      selection: { template_id: 'krea2', template_version: 1 },
      modified: true,
      changed_fields: ['height', 'prompt'],
    })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

    await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
    await expect(page).toHaveURL(/#\/studio\/krea2$/)
    await expect(page.getByRole('textbox', { name: '實際生成提示詞' })).toHaveValue(description)
    await expect(page.getByLabel('固定 seed')).toHaveValue('594361197674106')
    await expect(
      page.getByRole('group', { name: '比例與尺寸' }).getByRole('button', { name: '1024 × 1280' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before + 1)
  } finally {
    await request.post('/qa/krea2?enabled=false')
  }
})

test('unknown model, unavailable engine and incomplete FLUX never silently load a substitute', async ({
  page,
  request,
}) => {
  await page.route('**/api/flux/components', (route) =>
    route.fulfill({
      json: {
        engine_url: engine,
        groups: { diffusion_models: [], text_encoders: [], vae: [] },
        synced_at: null,
        sync_error: null,
      },
    }),
  )
  await page.goto('/#/studio/simple')
  await expect(page.getByRole('button', { name: '載入起始配方', exact: true })).toBeDisabled()
  await expect(page.locator('#simple-prompt')).toBeDisabled()
  await page
    .getByRole('group', { name: '起始配方' })
    .getByRole('button')
    .filter({ hasText: 'FLUX 插畫實驗' })
    .click()
  await expect(page.getByRole('button', { name: '載入起始配方', exact: true })).toBeDisabled()
  await request.post('/qa/engine/offline')
  await page.getByRole('button', { name: '重新檢查', exact: true }).click()
  await expect(
    page.getByRole('group', { name: '起始配方' }).getByRole('button').first(),
  ).toContainText('引擎離線')
})

test('blank description blocks submission and the Pony square keeps its original dimensions', async ({
  page,
  request,
}) => {
  await register(request, pony)
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/studio/simple')
  await page
    .getByRole('group', { name: '起始配方' })
    .getByRole('button')
    .filter({ hasText: '動漫場景' })
    .click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await expect(page.getByRole('button', { name: '1:1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('.simple-dimensions')).toHaveText('768 × 768')
  const description = page.locator('#simple-prompt')
  const generate = page.getByRole('button', { name: '生成圖片', exact: true })
  await expect(generate).toBeEnabled()
  for (const value of ['', '   ']) {
    await description.fill(value)
    await expect(generate).toBeDisabled()
    await expect(description).toHaveAttribute('aria-invalid', 'true')
  }
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  await description.fill('A quiet mountain village')
  await expect(generate).toBeEnabled()
})

for (const width of [1440, 390])
  test(`${width}px: full preset, explicit generation and direct artwork save`, async ({
    page,
    request,
  }, info) => {
    await register(request)
    const before = (await (await request.get('/qa/state')).json()).prompts
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/#/studio/simple')
    await page.getByRole('button', { name: '套用後修改', exact: true }).click()
    await expect(page.locator('#simple-prompt')).toHaveValue(/1girl/)
    await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeEnabled()
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
    await page.locator('#simple-prompt').fill('adult woman, blue hair, garden, illustration')
    await expect(page.getByText('已修改配方，不沿用原配置的驗收結論。')).toBeVisible()
    const response = page.waitForResponse(
      (value) => value.url().endsWith('/api/generate') && value.request().method() === 'POST',
    )
    await page.getByRole('button', { name: '生成圖片', exact: true }).click()
    const submitted = await response
    expect(submitted.ok()).toBeTruthy()
    const body = submitted.request().postDataJSON()
    expect(body).toMatchObject({
      checkpoint: 'demo.safetensors',
      width: 1024,
      height: 1024,
      steps: 28,
      cfg: 5,
      sampler_name: 'euler_ancestral',
      scheduler: 'normal',
      seed: '9007199254740993',
      loras: [],
    })
    await expect(page.getByRole('button', { name: '存入作品庫', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '存入作品庫', exact: true }).click()
    await expect(page.getByRole('button', { name: '已存入作品庫', exact: true })).toBeDisabled()
    await page.screenshot({ path: info.outputPath('simple-creation.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const accessibility = await new AxeBuilder({ page })
      .include('.atelier-shell')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze()
    expect(accessibility.violations).toEqual([])
  })

test('Pony transfers exact settings, preserves simple edits and protects an existing advanced form', async ({
  page,
  request,
}) => {
  await register(request, pony)
  await page.goto('/#/studio/checkpoint')
  await page.locator('#draft-prompt').fill('keep advanced draft')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page
    .getByRole('group', { name: '起始配方' })
    .getByRole('button')
    .filter({ hasText: '動漫場景' })
    .click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await page.locator('#simple-prompt').fill('score_9, source_anime, mountain lake, no humans')
  const transfer = page.getByRole('button', { name: '帶到進階工作台', exact: true })
  let acceptTransfer = false
  const respondToTransfer = (dialog: Dialog) =>
    acceptTransfer ? dialog.accept() : dialog.dismiss()
  page.on('dialog', respondToTransfer)
  const dismissed = page.waitForEvent('dialogclosed')
  await transfer.click()
  expect((await dismissed).message()).toContain('帶入簡易配方會取代目前進階工作台')
  await expect(page.locator('#draft-prompt')).toHaveValue('keep advanced draft')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await expect(page.locator('#simple-prompt')).toHaveValue(
    'score_9, source_anime, mountain lake, no humans',
  )
  acceptTransfer = true
  const accepted = page.waitForEvent('dialogclosed')
  await transfer.click()
  expect((await accepted).message()).toContain('帶入簡易配方會取代目前進階工作台')
  page.off('dialog', respondToTransfer)
  await expect(page.locator('#draft-prompt')).toHaveValue(
    'score_9, source_anime, mountain lake, no humans',
  )
  await expect(page.locator('#seed')).toHaveValue('9007199254740993')
  await expect(page.locator('#steps')).toHaveValue('20')
  await expect(page.locator('#cfg')).toHaveValue('5.5')
  await expect(page.locator('#sampler')).toHaveValue('dpmpp_2m')
  const submission = page.waitForResponse(
    (value) => value.url().endsWith('/api/generate') && value.request().method() === 'POST',
  )
  await page.getByRole('button', { name: '生成圖片', exact: true }).click()
  expect((await submission).ok()).toBeTruthy()
})

test('Schnell resolves four registered components, never auto submits and transfers FP8/CPU settings', async ({
  page,
  request,
}) => {
  await request.post('/qa/flux-extensions')
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/studio/simple')
  await page
    .getByRole('group', { name: '起始配方' })
    .getByRole('button')
    .filter({ hasText: 'FLUX 插畫實驗' })
    .click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await expect(page.locator('#simple-prompt')).toHaveValue(/An anime background/)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
  const submission = page.waitForResponse(
    (value) => value.url().endsWith('/api/flux/generate') && value.request().method() === 'POST',
  )
  await page.getByRole('button', { name: '生成圖片', exact: true }).click()
  const submitted = await submission
  expect(submitted.ok()).toBeTruthy()
  expect(submitted.request().postDataJSON()).toMatchObject({
    width: 512,
    height: 512,
    steps: 4,
    weight_dtype: 'fp8_e4m3fn',
    encoder_device: 'cpu',
    seed: '9007199254740993',
  })
  await expect(page.getByRole('button', { name: '存入作品庫', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
  await expect(page).toHaveURL(/#\/studio\/flux$/)
  await expect(page.locator('#flux-diffusion_model')).toHaveValue('flux1-schnell.safetensors')
  await expect(page.locator('#flux-dtype')).toHaveValue('fp8_e4m3fn')
  await expect(page.locator('#flux-device')).toHaveValue('cpu')
  await expect(page.locator('#flux-seed')).toHaveValue('9007199254740993')
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before + 1)
})

test('template cancellation retains edits; changing seed does not generate; engine change preserves the old source', async ({
  page,
  request,
}) => {
  await register(request)
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.goto('/#/studio/simple')
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await page.locator('#simple-prompt').fill('keep this English prompt')
  await page.getByRole('button', { name: '切換配方' }).click()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page
    .getByRole('group', { name: '起始配方' })
    .getByRole('button')
    .filter({ hasText: '動漫場景' })
    .click()
  await expect(page.locator('#simple-prompt')).toHaveValue('keep this English prompt')
  await page.getByRole('button', { name: '換 Seed，準備再畫一張', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '已更換 Seed' })).toBeVisible()
  await page.route('**/api/settings', (route) =>
    route.fulfill({ json: { comfy_url: 'http://changed-engine.invalid:8188' } }),
  )
  await page.getByRole('button', { name: '重新檢查', exact: true }).click()
  await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeDisabled()
  await expect(page.locator('#simple-prompt')).toHaveValue('keep this English prompt')
  await page.getByText('查看完整設定', { exact: true }).click()
  await expect(page.locator('.simple-recipe pre')).toContainText(engine)
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
})

test('a text recipe opens a new advanced studio without inheriting a previous redraw purpose', async ({
  page,
  request,
}) => {
  await register(request)
  await page.goto('/#/studio/flux')
  await page.getByRole('button', { name: '完整模式' }).click()
  await page.getByRole('button', { name: '圖片重繪', exact: true }).click()
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  await page.getByRole('button', { name: '帶到進階工作台', exact: true }).click()
  await expect(page.locator('#checkpoint-workflow')).toHaveValue('text2image')
  await expect(page.getByRole('button', { name: '文字創作', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('#draft-prompt')).toHaveValue(/1girl/)
})

test('cached advanced panel recovers the original uncertain simple request without another submission', async ({
  page,
  request,
}) => {
  await register(request)
  await page.goto('/#/studio/checkpoint')
  await page.getByRole('tab', { name: '簡易創作', exact: true }).click()
  await page.getByRole('button', { name: '套用後修改', exact: true }).click()
  const bodies: string[] = []
  await page.route('**/api/generate', async (route) => {
    bodies.push(route.request().postData()!)
    const result = await route.fetch()
    if (bodies.length === 1) await route.abort('connectionfailed')
    else await route.fulfill({ response: result })
  })
  const before = (await (await request.get('/qa/state')).json()).prompts
  await page.getByRole('button', { name: '生成圖片', exact: true }).click()
  await expect(page.getByRole('button', { name: '恢復原提交請求', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: '進階工作台', exact: true }).click()
  await page.getByRole('button', { name: '恢復原提交請求', exact: true }).click()
  await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeVisible()
  expect(bodies).toHaveLength(2)
  expect(bodies[1]).toBe(bodies[0])
  expect((await (await request.get('/qa/state')).json()).prompts).toBe(before + 1)
})

for (const width of [1440, 390])
  test(`${width}px: prefilled recipes, one-click completion, ratio submission and completed steps`, async ({
    page,
    request,
  }, info) => {
    await register(request)
    const before = (await (await request.get('/qa/state')).json()).prompts
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/#/studio/simple')
    const prompt = page.locator('#simple-prompt')
    await expect(prompt).toHaveValue(/1girl/)
    await expect(page.locator('.simple-steps [aria-current="step"]')).toContainText('選擇配方')
    await page
      .getByRole('group', { name: '模型內的起始配方' })
      .getByRole('button', { name: '森林旅人', exact: true })
      .click()
    await expect(prompt).toHaveValue(/forest/)
    await expect(page.locator('.simple-repair')).toContainText('還差 1 項')
    await page.getByRole('button', { name: '一鍵補齊 →', exact: true }).click()
    await expect(prompt).toBeEditable()
    await expect(page.locator('.simple-repair')).toHaveCount(0)
    await expect(page.locator('.simple-steps .completed')).toHaveCount(1)
    await expect(page.locator('.simple-steps [aria-current="step"]')).toContainText(
      '確認或修改描述',
    )
    const ratios = page.getByRole('group', { name: '比例', exact: true })
    await ratios.getByRole('button', { name: '3:4', exact: true }).click()
    await expect(page.locator('.simple-dimensions')).toHaveText('768 × 1024')
    await ratios.getByRole('button', { name: '16:9', exact: true }).click()
    await expect(page.locator('.simple-dimensions')).toHaveText('1280 × 720')
    await expect(ratios.getByRole('button', { name: '16:9', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before)
    if (width === 1440) {
      await page.locator('.simple-intro').scrollIntoViewIfNeeded()
      await page.screenshot({ path: info.outputPath('simple-redesign-desktop.png') })
    }
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/generate') && r.request().method() === 'POST',
    )
    await page.getByRole('button', { name: '生成圖片', exact: true }).click()
    const generated = await response
    expect(generated.ok(), await generated.text()).toBeTruthy()
    expect(generated.request().postDataJSON()).toMatchObject({ width: 1280, height: 720 })
    await expect(page.locator('.simple-steps [aria-current="step"]')).toContainText('保存成果')
    await expect(page.locator('.simple-steps .completed')).toHaveCount(3)
    await page.getByRole('button', { name: '存入作品庫', exact: true }).click()
    await expect(page.locator('.simple-steps .completed')).toHaveCount(4)
    await prompt.fill('adult woman, green cloak, forest path')
    await expect(page.locator('.simple-steps [aria-current="step"]')).toContainText(
      '確認或修改描述',
    )
    await expect(page.locator('.simple-steps .completed')).toHaveCount(1)
    await expect(page.getByRole('button', { name: '生成圖片', exact: true })).toBeEnabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(
      (
        await new AxeBuilder({ page })
          .include('.atelier-shell')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations,
    ).toEqual([])
    expect((await (await request.get('/qa/state')).json()).prompts).toBe(before + 1)
  })
